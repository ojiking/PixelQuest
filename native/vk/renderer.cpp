// New York Vulkan renderer. No browser, JS VM or WebGL at runtime.
#ifdef _WIN32
#define NOMINMAX
#define VK_USE_PLATFORM_WIN32_KHR
#include <windows.h>
#endif
#include <vulkan/vulkan.h>
#define GLM_FORCE_DEPTH_ZERO_TO_ONE
#include <glm/glm.hpp>
#include <glm/gtc/matrix_transform.hpp>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <vector>
#include <algorithm>
#include <chrono>
#include "shaders.inc"
#include "irradiance.hpp"

using namespace glm;
using std::vector;
static void fail(const char* reason,int code=0){
    char msg[512];
    snprintf(msg,sizeof(msg),"%s (%d)",reason,code);
    fprintf(stderr,"%s\n",msg);
#ifdef _WIN32
    MessageBoxA(nullptr,msg,"PixelQuest Vulkan",MB_ICONERROR);
#endif
    std::exit(1);
}
#define CHECK(call) do{VkResult result=(call);if(result<0)fail(#call,result);}while(0)
struct Image{
    VkImage image{};
    VkImageView view{};
    VkDeviceMemory memory{};
};
struct Buffer{VkBuffer buf{};VkDeviceMemory memory{};void* data{};};
struct Camera{mat4 vp,light;vec4 eye,sun;mat4 inverseVP;vec4 contact[12];};
struct Renderer{
    VkInstance instance{};
    VkPhysicalDevice gpu{};
    VkDevice dev{};
    VkQueue queue{};
    uint32_t family{};
    VkSurfaceKHR surface{};
    VkSwapchainKHR swap{};
    VkFormat output=VK_FORMAT_R8G8B8A8_UNORM;
    VkExtent2D extent{1600,900},shadowSize{4096,4096};
    VkExtent2D internal{};
    vector<Image> targets;
    Image shadow,hdr,depth;
    Buffer camera,geometry,readback,probes;
    VkDescriptorPool pool{};
    VkDescriptorSetLayout layout{};
    VkDescriptorSet sets[3]{};
    VkSampler sampler{};
    VkPipelineLayout pipeLayout{};
    VkPipeline pipes[3]{};
    VkRenderPass passes[3]{};
    vector<VkFramebuffer> fb;
    VkCommandPool commands{};
    VkCommandBuffer cmd{};
    VkSemaphore ready{},done{};
    vector<uint32_t> counts;
    struct Footprint { size_t draw;vec3 center;float radius; };
    vector<Footprint> feet;
    vector<mat4> models;
    const uint8_t* poses{};
    uint32_t frames{};
    vec3 origin{};
    float fov{},pan=0,zoom=1,yaw=0,exposure=.84f;
    bool capture{};
#ifdef _WIN32
    HWND window{};
#endif
    void init(){
        VkInstanceCreateInfo ci{VK_STRUCTURE_TYPE_INSTANCE_CREATE_INFO};
#ifdef _WIN32
        const char* ext[]={"VK_KHR_surface","VK_KHR_win32_surface"};
        if(!capture){ci.enabledExtensionCount=2;ci.ppEnabledExtensionNames=ext;}
#endif
        CHECK(vkCreateInstance(&ci,nullptr,&instance));
#ifdef _WIN32
        if(!capture){
            SetProcessDPIAware();
            HINSTANCE app=GetModuleHandleW(nullptr);
            WNDCLASSW wc{};wc.lpfnWndProc=DefWindowProcW;wc.hInstance=app;
            wc.lpszClassName=L"PixelQuestVK";wc.hCursor=LoadCursor(nullptr,IDC_ARROW);
            if(!RegisterClassW(&wc))fail("RegisterClass");
            window=CreateWindowW(wc.lpszClassName,L"PixelQuest | NY Vulkan",WS_POPUP|WS_VISIBLE,
                0,0,GetSystemMetrics(SM_CXSCREEN),GetSystemMetrics(SM_CYSCREEN),nullptr,nullptr,app,nullptr);
            if(!window)fail("CreateWindow");
            VkWin32SurfaceCreateInfoKHR si{VK_STRUCTURE_TYPE_WIN32_SURFACE_CREATE_INFO_KHR};
            si.hinstance=app;si.hwnd=window;
            CHECK(vkCreateWin32SurfaceKHR(instance,&si,nullptr,&surface));
        }
#else
        capture=true;
#endif
        uint32_t n=0;
        CHECK(vkEnumeratePhysicalDevices(instance,&n,nullptr));
        vector<VkPhysicalDevice> devices(n);
        CHECK(vkEnumeratePhysicalDevices(instance,&n,devices.data()));
        int best=-1;
        for(auto candidate:devices){
            VkPhysicalDeviceProperties info;vkGetPhysicalDeviceProperties(candidate,&info);
            int rank=info.deviceType==VK_PHYSICAL_DEVICE_TYPE_DISCRETE_GPU?3:
                info.deviceType==VK_PHYSICAL_DEVICE_TYPE_INTEGRATED_GPU?2:1;
            vkGetPhysicalDeviceQueueFamilyProperties(candidate,&n,nullptr);
            vector<VkQueueFamilyProperties> qs(n);
            vkGetPhysicalDeviceQueueFamilyProperties(candidate,&n,qs.data());
            for(uint32_t i=0;i<n;i++){
                VkBool32 ok=VK_TRUE;
                if(surface)CHECK(vkGetPhysicalDeviceSurfaceSupportKHR(candidate,i,surface,&ok));
                if(ok && (qs[i].queueFlags&VK_QUEUE_GRAPHICS_BIT) && rank>best){
                    gpu=candidate;family=i;best=rank;
                }
            }
        }
        if(!gpu)fail("No suitable Vulkan GPU");
        VkPhysicalDeviceProperties info;vkGetPhysicalDeviceProperties(gpu,&info);
        printf("GPU: %s\n",info.deviceName);
        float priority=1;
        VkDeviceQueueCreateInfo qi{VK_STRUCTURE_TYPE_DEVICE_QUEUE_CREATE_INFO};
        qi.queueFamilyIndex=family;qi.queueCount=1;qi.pQueuePriorities=&priority;
        VkDeviceCreateInfo di{VK_STRUCTURE_TYPE_DEVICE_CREATE_INFO};
        di.queueCreateInfoCount=1;di.pQueueCreateInfos=&qi;
        const char* swapExt="VK_KHR_swapchain";
        if(surface){di.enabledExtensionCount=1;di.ppEnabledExtensionNames=&swapExt;}
        CHECK(vkCreateDevice(gpu,&di,nullptr,&dev));
        vkGetDeviceQueue(dev,family,0,&queue);
        if(surface){
            VkSurfaceCapabilitiesKHR caps;
            CHECK(vkGetPhysicalDeviceSurfaceCapabilitiesKHR(gpu,surface,&caps));
            extent=caps.currentExtent;
            CHECK(vkGetPhysicalDeviceSurfaceFormatsKHR(gpu,surface,&n,nullptr));
            vector<VkSurfaceFormatKHR> formats(n);
            CHECK(vkGetPhysicalDeviceSurfaceFormatsKHR(gpu,surface,&n,formats.data()));
            auto fmt=formats.at(0);
            for(auto f:formats)if(f.format==VK_FORMAT_B8G8R8A8_UNORM && f.colorSpace==VK_COLOR_SPACE_SRGB_NONLINEAR_KHR)fmt=f;
            output=fmt.format;
            VkSwapchainCreateInfoKHR sc{VK_STRUCTURE_TYPE_SWAPCHAIN_CREATE_INFO_KHR};
            sc.surface=surface;sc.minImageCount=caps.minImageCount+1;
            if(caps.maxImageCount)sc.minImageCount=std::min(sc.minImageCount,caps.maxImageCount);
            sc.imageFormat=output;sc.imageColorSpace=fmt.colorSpace;sc.imageExtent=extent;
            sc.imageArrayLayers=1;sc.imageUsage=VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT;
            sc.preTransform=caps.currentTransform;sc.compositeAlpha=VK_COMPOSITE_ALPHA_OPAQUE_BIT_KHR;
            sc.presentMode=VK_PRESENT_MODE_FIFO_KHR;sc.clipped=VK_TRUE;
            CHECK(vkCreateSwapchainKHR(dev,&sc,nullptr,&swap));
            CHECK(vkGetSwapchainImagesKHR(dev,swap,&n,nullptr));
            vector<VkImage> images(n);CHECK(vkGetSwapchainImagesKHR(dev,swap,&n,images.data()));
            for(auto im:images)targets.push_back(image(output,extent,0,im));
            VkSemaphoreCreateInfo sem{VK_STRUCTURE_TYPE_SEMAPHORE_CREATE_INFO};
            CHECK(vkCreateSemaphore(dev,&sem,nullptr,&ready));CHECK(vkCreateSemaphore(dev,&sem,nullptr,&done));
        }else{
            targets.push_back(image(output,extent,VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT|VK_IMAGE_USAGE_TRANSFER_SRC_BIT));
            readback=buffer(extent.width*extent.height*4,VK_BUFFER_USAGE_TRANSFER_DST_BIT);
        }
        // Supersample up to 4K. Keep native resolution on larger displays.
        uint32_t scale=extent.width<=1920 && extent.height<=1080?2:1;
        internal={extent.width*scale,extent.height*scale};
        VkCommandPoolCreateInfo pi{VK_STRUCTURE_TYPE_COMMAND_POOL_CREATE_INFO};
        pi.flags=VK_COMMAND_POOL_CREATE_RESET_COMMAND_BUFFER_BIT;pi.queueFamilyIndex=family;
        CHECK(vkCreateCommandPool(dev,&pi,nullptr,&commands));
        VkCommandBufferAllocateInfo ai{VK_STRUCTURE_TYPE_COMMAND_BUFFER_ALLOCATE_INFO};
        ai.commandPool=commands;ai.commandBufferCount=1;
        CHECK(vkAllocateCommandBuffers(dev,&ai,&cmd));
    }
    VkDeviceMemory alloc(VkMemoryRequirements r,VkMemoryPropertyFlags flags){
        VkPhysicalDeviceMemoryProperties p;vkGetPhysicalDeviceMemoryProperties(gpu,&p);
        for(uint32_t i=0;i<p.memoryTypeCount;i++)if((r.memoryTypeBits&(1u<<i)) &&
            (p.memoryTypes[i].propertyFlags&flags)==flags){
            VkMemoryAllocateInfo ai{VK_STRUCTURE_TYPE_MEMORY_ALLOCATE_INFO};
            ai.allocationSize=r.size;ai.memoryTypeIndex=i;
            VkDeviceMemory m;CHECK(vkAllocateMemory(dev,&ai,nullptr,&m));return m;
        }
        fail("GPU memory type");return {};
    }
    Buffer buffer(size_t size,VkBufferUsageFlags usage){
        Buffer b;
        VkBufferCreateInfo ci{VK_STRUCTURE_TYPE_BUFFER_CREATE_INFO};ci.size=size;ci.usage=usage;
        CHECK(vkCreateBuffer(dev,&ci,nullptr,&b.buf));
        VkMemoryRequirements r;vkGetBufferMemoryRequirements(dev,b.buf,&r);
        b.memory=alloc(r,VK_MEMORY_PROPERTY_HOST_VISIBLE_BIT|VK_MEMORY_PROPERTY_HOST_COHERENT_BIT);
        CHECK(vkBindBufferMemory(dev,b.buf,b.memory,0));CHECK(vkMapMemory(dev,b.memory,0,size,0,&b.data));
        return b;
    }
    Image image(VkFormat format,VkExtent2D size,VkImageUsageFlags usage,VkImage existing={}){
        Image a;a.image=existing;
        if(!existing){
            VkImageCreateInfo ci{VK_STRUCTURE_TYPE_IMAGE_CREATE_INFO};
            ci.imageType=VK_IMAGE_TYPE_2D;ci.extent={size.width,size.height,1};ci.format=format;
            ci.mipLevels=ci.arrayLayers=1;ci.samples=VK_SAMPLE_COUNT_1_BIT;ci.usage=usage;
            CHECK(vkCreateImage(dev,&ci,nullptr,&a.image));
            VkMemoryRequirements r;vkGetImageMemoryRequirements(dev,a.image,&r);
            a.memory=alloc(r,VK_MEMORY_PROPERTY_DEVICE_LOCAL_BIT);
            CHECK(vkBindImageMemory(dev,a.image,a.memory,0));
        }
        VkImageViewCreateInfo vi{VK_STRUCTURE_TYPE_IMAGE_VIEW_CREATE_INFO};
        vi.image=a.image;vi.format=format;vi.viewType=VK_IMAGE_VIEW_TYPE_2D;
        vi.subresourceRange={format==VK_FORMAT_D32_SFLOAT?VK_IMAGE_ASPECT_DEPTH_BIT:VK_IMAGE_ASPECT_COLOR_BIT,0,1,0,1};
        CHECK(vkCreateImageView(dev,&vi,nullptr,&a.view));return a;
    }
    void resources(const uint8_t* data,size_t bytes){
        auto word=[&](size_t off){uint32_t x;memcpy(&x,data+off,4);return x;};
        uint32_t draws=word(4);frames=word(8);
        memcpy(&origin,data+12,12);
        mat4 original;memcpy(&original,data+24,64);
        fov=2*atan(1.f/length(vec2(original[1][1],original[2][1])));
        size_t p=88,offset=0;
        geometry=buffer(bytes,VK_BUFFER_USAGE_VERTEX_BUFFER_BIT);
        for(uint32_t i=0;i<draws;i++){
            auto n=word(p);p+=4;counts.push_back(n);
            memcpy((uint8_t*)geometry.data+offset,data+p,20*n);offset+=20*n;p+=20*n;
        }
        poses=data+p;
        // Infer sole centres once from the animated meshes, never from screen positions.
        size_t start=88;
        models.resize(draws);
        for(uint32_t i=0;i<draws;i++){
            start+=4;
            mat4 pose;memcpy(&pose,poses+64*i,64);
            vec3 lo(1000),hi(-1000);
            for(size_t k=0;k<counts[i];k++){
                indirect::Quad q;memcpy(&q,data+start+20*k,20);
                if(!(q.material&128))break;
                vec3 local=vec3(q.origin[0],q.origin[1],q.origin[2])/512.f;
                if((pose*vec4(local,1)).y<.085f){lo=min(lo,local);hi=max(hi,local);}
            }
            if(hi.x>lo.x && feet.size()<12)feet.push_back({i,(lo+hi)*.5f,std::clamp(.6f*(hi.x-lo.x),.18f,.38f)});
            start+=20*counts[i];
        }
        probes=buffer(indirect::bytes,VK_BUFFER_USAGE_STORAGE_BUFFER_BIT);
        indirect::bake(geometry.data,counts,poses,probes.data);
        printf("%zu draws, %zu quads, %d poses\n",counts.size(),offset/20,frames);
        camera=buffer(sizeof(Camera),VK_BUFFER_USAGE_UNIFORM_BUFFER_BIT);
        const auto ds=VK_IMAGE_USAGE_SAMPLED_BIT|VK_IMAGE_USAGE_DEPTH_STENCIL_ATTACHMENT_BIT;
        shadow=image(VK_FORMAT_D32_SFLOAT,shadowSize,ds);
        depth=image(VK_FORMAT_D32_SFLOAT,internal,ds);
        hdr=image(VK_FORMAT_R16G16B16A16_SFLOAT,internal,VK_IMAGE_USAGE_COLOR_ATTACHMENT_BIT|VK_IMAGE_USAGE_SAMPLED_BIT);
        VkSamplerCreateInfo si{VK_STRUCTURE_TYPE_SAMPLER_CREATE_INFO};
        si.addressModeU=si.addressModeV=si.addressModeW=VK_SAMPLER_ADDRESS_MODE_CLAMP_TO_EDGE;
        CHECK(vkCreateSampler(dev,&si,nullptr,&sampler));
        VkDescriptorSetLayoutBinding bindings[5]{};
        for(uint32_t i=0;i<4;i++)bindings[i]={i,i?VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER:VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER,
            1,VK_SHADER_STAGE_VERTEX_BIT|VK_SHADER_STAGE_FRAGMENT_BIT,nullptr};
        VkDescriptorSetLayoutCreateInfo li{VK_STRUCTURE_TYPE_DESCRIPTOR_SET_LAYOUT_CREATE_INFO};
        bindings[4]={4,VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,1,VK_SHADER_STAGE_VERTEX_BIT,nullptr};
        li.bindingCount=5;li.pBindings=bindings;CHECK(vkCreateDescriptorSetLayout(dev,&li,nullptr,&layout));
        VkDescriptorPoolSize sizes[]={{VK_DESCRIPTOR_TYPE_UNIFORM_BUFFER,3},{VK_DESCRIPTOR_TYPE_COMBINED_IMAGE_SAMPLER,9},{VK_DESCRIPTOR_TYPE_STORAGE_BUFFER,3}};
        VkDescriptorPoolCreateInfo pi{VK_STRUCTURE_TYPE_DESCRIPTOR_POOL_CREATE_INFO};
        pi.poolSizeCount=3;pi.pPoolSizes=sizes;pi.maxSets=3;CHECK(vkCreateDescriptorPool(dev,&pi,nullptr,&pool));
        VkDescriptorSetAllocateInfo ai{VK_STRUCTURE_TYPE_DESCRIPTOR_SET_ALLOCATE_INFO};
        ai.descriptorPool=pool;ai.descriptorSetCount=1;ai.pSetLayouts=&layout;
        for(auto& set:sets){
            CHECK(vkAllocateDescriptorSets(dev,&ai,&set));
            VkDescriptorBufferInfo bi{camera.buf,0,sizeof(Camera)};
            VkDescriptorBufferInfo indirectLight{probes.buf,0,indirect::bytes};
            VkWriteDescriptorSet storage{VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET};
            storage.dstSet=set;storage.dstBinding=4;storage.descriptorCount=1;
            storage.descriptorType=VK_DESCRIPTOR_TYPE_STORAGE_BUFFER;storage.pBufferInfo=&indirectLight;
            vkUpdateDescriptorSets(dev,1,&storage,0,nullptr);
            VkImageView views[]={nullptr,shadow.view,hdr.view,depth.view};
            for(uint32_t i=0;i<4;i++){
                VkDescriptorImageInfo ii{sampler,views[i],VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL};
                VkWriteDescriptorSet w{VK_STRUCTURE_TYPE_WRITE_DESCRIPTOR_SET};
                w.dstSet=set;w.dstBinding=i;w.descriptorCount=1;w.descriptorType=bindings[i].descriptorType;
                w.pBufferInfo=&bi;w.pImageInfo=&ii;vkUpdateDescriptorSets(dev,1,&w,0,nullptr);
            }
        }
        VkPushConstantRange pc{VK_SHADER_STAGE_VERTEX_BIT|VK_SHADER_STAGE_FRAGMENT_BIT,0,64};
        VkPipelineLayoutCreateInfo pl{VK_STRUCTURE_TYPE_PIPELINE_LAYOUT_CREATE_INFO};
        pl.setLayoutCount=1;pl.pSetLayouts=&layout;pl.pushConstantRangeCount=1;pl.pPushConstantRanges=&pc;
        CHECK(vkCreatePipelineLayout(dev,&pl,nullptr,&pipeLayout));
    }
    void pipeline(int pass){
        bool lit=pass==1,post=pass==2;
        auto size=post?extent:lit?internal:shadowSize;
        VkAttachmentDescription desc[2]{};
        for(int i=0;i<1+lit;i++){
            auto& a=desc[i];a.format=post?output:lit&&!i?VK_FORMAT_R16G16B16A16_SFLOAT:VK_FORMAT_D32_SFLOAT;
            a.samples=VK_SAMPLE_COUNT_1_BIT;a.loadOp=VK_ATTACHMENT_LOAD_OP_CLEAR;
            a.storeOp=VK_ATTACHMENT_STORE_OP_STORE;a.stencilLoadOp=VK_ATTACHMENT_LOAD_OP_DONT_CARE;
            a.stencilStoreOp=VK_ATTACHMENT_STORE_OP_DONT_CARE;
            a.finalLayout=post?(capture?VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL:VK_IMAGE_LAYOUT_PRESENT_SRC_KHR):VK_IMAGE_LAYOUT_SHADER_READ_ONLY_OPTIMAL;
        }
        VkAttachmentReference col{0,VK_IMAGE_LAYOUT_COLOR_ATTACHMENT_OPTIMAL},dep{lit?1u:0u,VK_IMAGE_LAYOUT_DEPTH_STENCIL_ATTACHMENT_OPTIMAL};
        VkSubpassDescription sub{};
        if(pass){sub.colorAttachmentCount=1;sub.pColorAttachments=&col;}
        if(!post)sub.pDepthStencilAttachment=&dep;
        VkSubpassDependency barrier{};
        barrier.srcSubpass=0;barrier.dstSubpass=VK_SUBPASS_EXTERNAL;
        barrier.srcStageMask=VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT|VK_PIPELINE_STAGE_LATE_FRAGMENT_TESTS_BIT|VK_PIPELINE_STAGE_EARLY_FRAGMENT_TESTS_BIT;
        barrier.srcAccessMask=VK_ACCESS_COLOR_ATTACHMENT_WRITE_BIT|VK_ACCESS_DEPTH_STENCIL_ATTACHMENT_WRITE_BIT;
        barrier.dstStageMask=post?VK_PIPELINE_STAGE_TRANSFER_BIT:VK_PIPELINE_STAGE_FRAGMENT_SHADER_BIT;
        barrier.dstAccessMask=post?VK_ACCESS_TRANSFER_READ_BIT:VK_ACCESS_SHADER_READ_BIT;
        VkRenderPassCreateInfo rp{VK_STRUCTURE_TYPE_RENDER_PASS_CREATE_INFO};
        rp.attachmentCount=1+lit;rp.pAttachments=desc;rp.subpassCount=1;rp.pSubpasses=&sub;
        rp.dependencyCount=1;rp.pDependencies=&barrier;
        CHECK(vkCreateRenderPass(dev,&rp,nullptr,&passes[pass]));
        for(size_t i=0;i<(post?targets.size():1);i++){
            VkImageView views[]={post?targets[i].view:lit?hdr.view:shadow.view,depth.view};
            VkFramebufferCreateInfo f{VK_STRUCTURE_TYPE_FRAMEBUFFER_CREATE_INFO};
            f.renderPass=passes[pass];f.width=size.width;f.height=size.height;f.layers=1;
            f.attachmentCount=1+lit;f.pAttachments=views;VkFramebuffer handle;
            CHECK(vkCreateFramebuffer(dev,&f,nullptr,&handle));fb.push_back(handle);
        }
        VkPipelineShaderStageCreateInfo stages[2]{};
        auto stage=[&](int i,auto& code){
            VkShaderModuleCreateInfo s{VK_STRUCTURE_TYPE_SHADER_MODULE_CREATE_INFO};
            s.codeSize=sizeof(code);s.pCode=code;
            auto& a=stages[i];a.sType=VK_STRUCTURE_TYPE_PIPELINE_SHADER_STAGE_CREATE_INFO;
            a.stage=i?VK_SHADER_STAGE_FRAGMENT_BIT:VK_SHADER_STAGE_VERTEX_BIT;a.pName="main";
            CHECK(vkCreateShaderModule(dev,&s,nullptr,&a.module));
        };
        if(post){stage(0,postVert);stage(1,postFrag);}
        else if(lit){stage(0,sceneVert);stage(1,sceneFrag);}
        else stage(0,shadowVert);
        VkVertexInputBindingDescription binding{0,20,VK_VERTEX_INPUT_RATE_INSTANCE};
        VkVertexInputAttributeDescription attr[]={{0,0,VK_FORMAT_R16G16_SINT,0},{1,0,VK_FORMAT_R16G16_SINT,4},
            {2,0,VK_FORMAT_R16G16_UINT,8},{3,0,VK_FORMAT_R8G8B8A8_UINT,12},{4,0,VK_FORMAT_R8G8B8A8_UINT,16}};
        VkPipelineVertexInputStateCreateInfo vi{VK_STRUCTURE_TYPE_PIPELINE_VERTEX_INPUT_STATE_CREATE_INFO};
        if(!post){vi.vertexBindingDescriptionCount=1;vi.pVertexBindingDescriptions=&binding;
            vi.vertexAttributeDescriptionCount=5;vi.pVertexAttributeDescriptions=attr;}
        VkPipelineInputAssemblyStateCreateInfo ia{VK_STRUCTURE_TYPE_PIPELINE_INPUT_ASSEMBLY_STATE_CREATE_INFO};
        ia.topology=VK_PRIMITIVE_TOPOLOGY_TRIANGLE_LIST;
        VkViewport viewport{0,0,float(size.width),float(size.height),0,1};VkRect2D rect{{0,0},size};
        VkPipelineViewportStateCreateInfo vp{VK_STRUCTURE_TYPE_PIPELINE_VIEWPORT_STATE_CREATE_INFO};
        vp.viewportCount=vp.scissorCount=1;vp.pViewports=&viewport;vp.pScissors=&rect;
        VkPipelineRasterizationStateCreateInfo rs{VK_STRUCTURE_TYPE_PIPELINE_RASTERIZATION_STATE_CREATE_INFO};
        rs.lineWidth=1;rs.cullMode=post?VK_CULL_MODE_NONE:VK_CULL_MODE_BACK_BIT;
        rs.frontFace=VK_FRONT_FACE_COUNTER_CLOCKWISE;
        VkPipelineMultisampleStateCreateInfo ms{VK_STRUCTURE_TYPE_PIPELINE_MULTISAMPLE_STATE_CREATE_INFO};
        ms.rasterizationSamples=VK_SAMPLE_COUNT_1_BIT;
        VkPipelineDepthStencilStateCreateInfo ds{VK_STRUCTURE_TYPE_PIPELINE_DEPTH_STENCIL_STATE_CREATE_INFO};
        ds.depthTestEnable=ds.depthWriteEnable=!post;ds.depthCompareOp=VK_COMPARE_OP_LESS;
        VkPipelineColorBlendAttachmentState attachment{};attachment.colorWriteMask=15;
        VkPipelineColorBlendStateCreateInfo blend{VK_STRUCTURE_TYPE_PIPELINE_COLOR_BLEND_STATE_CREATE_INFO};
        if(pass){blend.attachmentCount=1;blend.pAttachments=&attachment;}
        VkGraphicsPipelineCreateInfo ci{VK_STRUCTURE_TYPE_GRAPHICS_PIPELINE_CREATE_INFO};
        ci.stageCount=pass?2:1;ci.pStages=stages;ci.pVertexInputState=&vi;ci.pInputAssemblyState=&ia;
        ci.pViewportState=&vp;ci.pRasterizationState=&rs;ci.pMultisampleState=&ms;
        ci.pDepthStencilState=&ds;ci.pColorBlendState=&blend;ci.layout=pipeLayout;ci.renderPass=passes[pass];
        CHECK(vkCreateGraphicsPipelines(dev,{},1,&ci,nullptr,&pipes[pass]));
        for(uint32_t i=0;i<ci.stageCount;i++)vkDestroyShaderModule(dev,stages[i].module,nullptr);
    }
    void render(float time){
        uint32_t index=0;
        if(swap)CHECK(vkAcquireNextImageKHR(dev,swap,UINT64_MAX,ready,{},&index));
        const vec3 focus(origin.x+pan,1.7f,-.6f);
        float distance=origin.z-focus.z;
        vec3 eye=focus+vec3(distance*std::sin(yaw),origin.y-1.7f,distance*std::cos(yaw))*zoom;
        vec3 dir=normalize(vec3(-.68f,.88f,.38f));
        auto proj=perspective(fov,float(extent.width)/extent.height,.1f,120.f);
        auto ort=ortho(-12.f,12.f,-12.f,12.f,.1f,65.f);
        proj[1][1]*=-1;ort[1][1]*=-1;
        Camera c{proj*lookAt(eye,focus,vec3(0,1,0)),ort*lookAt(focus+dir*30.f,focus,vec3(0,1,0)),vec4(eye,1),vec4(dir,1),mat4(1)};c.inverseVP=inverse(c.vp);
        // Share identical poses across the light and camera passes.
        float t=frames>1?std::abs(std::fmod(time*12,2.f*(frames-1))-(frames-1)):0;
        size_t frame=size_t(t);
        for(size_t j=0;j<counts.size();j++){
            mat4 a,b;
            memcpy(&a,poses+(frame*counts.size()+j)*64,64);
            memcpy(&b,poses+((frame+1)%frames*counts.size()+j)*64,64);
            models[j]=a+(b-a)*(t-float(frame));
        }
        for(auto& point:c.contact)point=vec4(0);
        for(size_t i=0;i<feet.size();i++){
            auto& foot=feet[i];vec4 point=models[foot.draw]*vec4(foot.center,1);
            c.contact[i]=vec4(point.x,point.z,foot.radius,1.f-smoothstep(.07f,.2f,point.y));
        }
        memcpy(camera.data,&c,sizeof(c));
        VkCommandBufferBeginInfo begin{VK_STRUCTURE_TYPE_COMMAND_BUFFER_BEGIN_INFO};
        CHECK(vkBeginCommandBuffer(cmd,&begin));
        for(int i=0;i<3;i++){
            VkClearValue values[2]{};values[0].color={{.64f,.55f,.51f,0}};
            values[i==1?1:0].depthStencil={1,0};
            VkRenderPassBeginInfo rp{VK_STRUCTURE_TYPE_RENDER_PASS_BEGIN_INFO};
            rp.renderPass=passes[i];rp.framebuffer=fb[i+(i==2?index:0)];
            rp.renderArea.extent=i==2?extent:i?internal:shadowSize;
            rp.clearValueCount=i==1?2:1;rp.pClearValues=values;
            vkCmdBeginRenderPass(cmd,&rp,VK_SUBPASS_CONTENTS_INLINE);
            vkCmdBindPipeline(cmd,VK_PIPELINE_BIND_POINT_GRAPHICS,pipes[i]);
            vkCmdBindDescriptorSets(cmd,VK_PIPELINE_BIND_POINT_GRAPHICS,pipeLayout,0,1,&sets[i],0,nullptr);
            auto flags=VK_SHADER_STAGE_VERTEX_BIT|VK_SHADER_STAGE_FRAGMENT_BIT;
            if(i==2){
                float tone[]={exposure,float(output==VK_FORMAT_B8G8R8A8_SRGB||output==VK_FORMAT_R8G8B8A8_SRGB),float(internal.width/extent.width)};
                vkCmdPushConstants(cmd,pipeLayout,flags,0,sizeof(tone),tone);
                vkCmdDraw(cmd,3,1,0,0);
            }else{
                VkDeviceSize offset=0;vkCmdBindVertexBuffers(cmd,0,1,&geometry.buf,&offset);
                uint32_t first=0;
                for(size_t j=0;j<counts.size();j++){
                    auto& model=models[j];
                    vkCmdPushConstants(cmd,pipeLayout,flags,0,64,&model);
                    vkCmdDraw(cmd,6,counts[j],0,first);first+=counts[j];
                }
            }
            vkCmdEndRenderPass(cmd);
        }
        if(capture){
            VkBufferImageCopy cp{};cp.imageSubresource={VK_IMAGE_ASPECT_COLOR_BIT,0,0,1};
            cp.imageExtent={extent.width,extent.height,1};
            vkCmdCopyImageToBuffer(cmd,targets[0].image,VK_IMAGE_LAYOUT_TRANSFER_SRC_OPTIMAL,readback.buf,1,&cp);
        }
        CHECK(vkEndCommandBuffer(cmd));
        VkPipelineStageFlags waitStage=VK_PIPELINE_STAGE_COLOR_ATTACHMENT_OUTPUT_BIT;
        VkSubmitInfo submit{VK_STRUCTURE_TYPE_SUBMIT_INFO};
        submit.commandBufferCount=1;submit.pCommandBuffers=&cmd;
        if(swap){submit.waitSemaphoreCount=submit.signalSemaphoreCount=1;
            submit.pWaitSemaphores=&ready;submit.pWaitDstStageMask=&waitStage;submit.pSignalSemaphores=&done;}
        CHECK(vkQueueSubmit(queue,1,&submit,{}));
        if(swap){
            VkPresentInfoKHR present{VK_STRUCTURE_TYPE_PRESENT_INFO_KHR};
            present.waitSemaphoreCount=1;present.pWaitSemaphores=&done;present.swapchainCount=1;
            present.pSwapchains=&swap;present.pImageIndices=&index;CHECK(vkQueuePresentKHR(queue,&present));
        }
        CHECK(vkQueueWaitIdle(queue));
    }
    void loop(){
        if(capture){
            render(0);
            auto f=fopen("ny-vulkan.ppm","wb");if(!f)fail("Capture file");
            fprintf(f,"P6\n%u %u\n255\n",extent.width,extent.height);
            for(unsigned i=0;i<extent.width*extent.height;i++)fwrite((uint8_t*)readback.data+i*4,1,3,f);
            fclose(f);return;
        }
#ifdef _WIN32
        using clock=std::chrono::steady_clock;
        auto last=clock::now();float time=0;
        while(IsWindow(window)){
            MSG m;while(PeekMessageW(&m,nullptr,0,0,PM_REMOVE)){TranslateMessage(&m);DispatchMessageW(&m);}
            if(!IsWindow(window))break;
            if(GetForegroundWindow()!=window||IsIconic(window)){Sleep(40);continue;}
            auto down=[](int k){return (GetAsyncKeyState(k)&0x8000)!=0;};
            if(down(VK_ESCAPE))break;
            auto now=clock::now();float dt=std::min(.08f,std::chrono::duration<float>(now-last).count());last=now;
            if(!down(VK_SPACE))time+=dt;
            pan=std::clamp(pan+dt*4*(down('D')-down('A')),-4.f,7.f);
            zoom=std::clamp(zoom+dt*.65f*(down('S')-down('W')),.31f,1.28f);
            yaw=std::clamp(yaw+dt*.5f*(down('E')-down('Q')),-.38f,.38f);
            exposure=std::clamp(exposure+dt*(down(VK_UP)-down(VK_DOWN)),.25f,2.5f);
            if(down('R')){pan=yaw=0;zoom=1;exposure=.84f;}
            render(time);
        }
#endif
    }
    ~Renderer(){
        for(auto f:fb)vkDestroyFramebuffer(dev,f,nullptr);
        for(int i=0;i<3;i++){vkDestroyPipeline(dev,pipes[i],nullptr);vkDestroyRenderPass(dev,passes[i],nullptr);}
        vkDestroyCommandPool(dev,commands,nullptr);vkDestroyDescriptorPool(dev,pool,nullptr);
        vkDestroyPipelineLayout(dev,pipeLayout,nullptr);vkDestroyDescriptorSetLayout(dev,layout,nullptr);
        vkDestroySampler(dev,sampler,nullptr);
        for(auto b:{camera,geometry,readback,probes})if(b.buf){
            vkUnmapMemory(dev,b.memory);vkDestroyBuffer(dev,b.buf,nullptr);vkFreeMemory(dev,b.memory,nullptr);}
        for(auto a:{depth,hdr,shadow})targets.push_back(a);
        for(auto a:targets){
            vkDestroyImageView(dev,a.view,nullptr);
            if(a.memory){vkDestroyImage(dev,a.image,nullptr);vkFreeMemory(dev,a.memory,nullptr);}
        }
        if(swap){
            vkDestroySemaphore(dev,ready,nullptr);vkDestroySemaphore(dev,done,nullptr);
            vkDestroySwapchainKHR(dev,swap,nullptr);vkDestroySurfaceKHR(instance,surface,nullptr);
        }
        vkDestroyDevice(dev,nullptr);vkDestroyInstance(instance,nullptr);
    }
};
extern "C" int run_vulkan(const uint8_t* scene,size_t bytes,int headless){
    Renderer r;r.capture=headless!=0;r.init();r.resources(scene,bytes);
    for(int i=0;i<3;i++)r.pipeline(i);
    r.loop();return 0;
}
