/**
 * 去雾算法核心模块
 * 包含所有去雾相关的计算函数
 * @author 织
 */

import { createDarkChannelShader, createTransmissionShader, createSpatialAdaptiveTransmissionShader, createRecoverImageShader } from './shaders.js';
import { createBuffer } from './gpu-utils.js';
import { bufferToImageData } from './image-utils.js';

/**
 * 计算暗通道 (WebGPU版本)
 * @param {GPUDevice} device - WebGPU设备
 * @param {GPUTexture} inputTexture - 输入纹理
 * @param {number} width - 图像宽度
 * @param {number} height - 图像高度
 * @param {number} windowSize - 窗口大小
 * @returns {Promise<GPUBuffer>} 暗通道缓冲区
 */
export const computeDarkChannelGPU = async (device, inputTexture, width, height, windowSize = 15) => {
  const shader = createDarkChannelShader(device);
  // 暗通道每个像素只需要一个f32值
  const outputBuffer = createBuffer(device, width * height * 4, 'DarkChannelOutputBuffer'); // 4 bytes per f32
  
  const uniformBuffer = device.createBuffer({
    label: 'DarkChannelUniformBuffer',
    size: 12, // 3 * f32
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  });
  
  const uniformData = new Float32Array([width, height, windowSize]);
  device.queue.writeBuffer(uniformBuffer, 0, uniformData);
  
  const pipeline = device.createComputePipeline({
    label: 'DarkChannelPipeline',
    layout: 'auto',
    compute: { module: shader, entryPoint: 'computeDarkChannel' }
  });
  
  // 使用pipeline的getBindGroupLayout来创建兼容的BindGroup
  const bindGroup = device.createBindGroup({
    label: 'DarkChannelBindGroup',
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniformBuffer } },
      { binding: 1, resource: inputTexture.createView({ format: 'rgba8unorm' }) },
      { binding: 2, resource: { buffer: outputBuffer } }
    ]
  });
  
  const commandEncoder = device.createCommandEncoder();
  const computePass = commandEncoder.beginComputePass();
  computePass.setPipeline(pipeline);
  computePass.setBindGroup(0, bindGroup);
  computePass.dispatchWorkgroups(Math.ceil(width / 8), Math.ceil(height / 8));
  computePass.end();
  
  device.queue.submit([commandEncoder.finish()]);
  
  // 确保计算完成
  await device.queue.onSubmittedWorkDone();
  
  return outputBuffer;
};

/**
 * 估计大气光 (CPU版本，支持分别估计RGB通道)
 * @param {ImageData} imageData - 输入图像数据
 * @param {Uint8ClampedArray} darkChannel - 暗通道图像
 * @param {number} topRatio - 取前topRatio%的像素，默认为0.1
 * @param {string} channel - 指定通道，'r', 'g', 'b', 'luminance' 或 'all'，默认为'luminance'
 * @returns {number|Object} 估计的大气光值，channel为'all'时返回RGB对象
 */
export const estimateAtmosphericLight = (imageData, darkChannel, topRatio = 0.1, channel = 'luminance') => {
  const { data, width, height } = imageData;
  const totalPixels = width * height;
  const topCount = Math.floor(totalPixels * topRatio);
  
  // 创建索引数组并排序
  const indices = new Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    indices[i] = i;
  }
  
  // 按暗通道值降序排序
  indices.sort((a, b) => darkChannel[b] - darkChannel[a]);
  
  if (channel === 'all') {
    // 分别估计RGB通道的大气光
    let maxIntensityR = 0, maxIntensityG = 0, maxIntensityB = 0;
    
    // 在前topRatio%的像素中寻找最亮的像素
    for (let i = 0; i < topCount; i++) {
      const idx = indices[i];
      const pixelIdx = idx * 4;
      const r = data[pixelIdx];
      const g = data[pixelIdx + 1];
      const b = data[pixelIdx + 2];
      
      if (r > maxIntensityR) maxIntensityR = r;
      if (g > maxIntensityG) maxIntensityG = g;
      if (b > maxIntensityB) maxIntensityB = b;
    }
    
    return {
      r: maxIntensityR / 255,
      g: maxIntensityG / 255,
      b: maxIntensityB / 255,
      luminance: (maxIntensityR * 0.299 + maxIntensityG * 0.587 + maxIntensityB * 0.114) / 255
    };
  } else {
    let maxIntensity = 0;
    
    // 在前topRatio%的像素中寻找最亮的像素
    for (let i = 0; i < topCount; i++) {
      const idx = indices[i];
      const pixelIdx = idx * 4;
      let intensity;
      
      switch (channel) {
        case 'r':
          intensity = data[pixelIdx];
          break;
        case 'g':
          intensity = data[pixelIdx + 1];
          break;
        case 'b':
          intensity = data[pixelIdx + 2];
          break;
        case 'luminance':
        default:
          // 使用人眼亮度权重
          intensity = data[pixelIdx] * 0.299 + data[pixelIdx + 1] * 0.587 + data[pixelIdx + 2] * 0.114;
          break;
      }
      
      if (intensity > maxIntensity) {
        maxIntensity = intensity;
      }
    }
    
    return maxIntensity / 255; // 归一化到0-1范围
  }
};

/**
 * 估计透射率图 (WebGPU版本)
 * @param {GPUDevice} device - WebGPU设备
 * @param {GPUBuffer} darkChannelBuffer - 暗通道缓冲区
 * @param {number} atmosphericLight - 大气光值
 * @param {number} width - 图像宽度
 * @param {number} height - 图像高度
 * @param {number} omega - 去雾强度参数
 * @returns {Promise<GPUBuffer>} 透射率缓冲区
 */
export const estimateTransmissionGPU = async (device, darkChannelBuffer, atmosphericLight, width, height, omega = 0.95) => {
  const shader = createTransmissionShader(device);
  // 透射率每个像素只需要一个f32值
  const transmissionBuffer = createBuffer(device, width * height * 4, 'TransmissionBuffer'); // 4 bytes per f32
  
  const uniformBuffer = device.createBuffer({
    size: 16, // 4 * f32
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  });
  
  // 修复uniform数据格式：全部使用f32
  const uniformData = new Float32Array([width, height, atmosphericLight, omega]);
  device.queue.writeBuffer(uniformBuffer, 0, uniformData);
  
  const pipeline = device.createComputePipeline({
    label: 'TransmissionPipeline',
    layout: 'auto',
    compute: { module: shader, entryPoint: 'estimateTransmission' }
  });
  
  // 使用pipeline的getBindGroupLayout来创建兼容的BindGroup
  const bindGroup = device.createBindGroup({
    label: 'TransmissionBindGroup',
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniformBuffer } },
      { binding: 1, resource: { buffer: darkChannelBuffer } },
      { binding: 2, resource: { buffer: transmissionBuffer } }
    ]
  });
  
  const commandEncoder = device.createCommandEncoder();
  const computePass = commandEncoder.beginComputePass();
  computePass.setPipeline(pipeline);
  computePass.setBindGroup(0, bindGroup);
  computePass.dispatchWorkgroups(Math.ceil(width * height / 256));
  computePass.end();
  
  device.queue.submit([commandEncoder.finish()]);
  
  // 确保计算完成
  await device.queue.onSubmittedWorkDone();
  
  return transmissionBuffer;
};

/**
 * 空间自适应透射率估计 (WebGPU版本)
 * @param {GPUDevice} device - WebGPU设备
 * @param {GPUBuffer} darkChannelBuffer - 暗通道缓冲区
 * @param {number} atmosphericLight - 大气光值
 * @param {number} width - 图像宽度
 * @param {number} height - 图像高度
 * @param {Object} adaptiveOptions - 自适应参数选项
 * @returns {Promise<GPUBuffer>} 透射率缓冲区
 */
export const estimateSpatialAdaptiveTransmissionGPU = async (device, darkChannelBuffer, atmosphericLight, width, height, userOmega, userT0, adaptiveOptions = {}) => {
  const {
    omegaAdjustRange = 0.2,
    t0AdjustRange = 0.05,
    hazeWeight = 0.6,
    atmosphericWeight = 0.4,
    adaptiveStrength = 1.0
  } = adaptiveOptions;
  
  const shader = createSpatialAdaptiveTransmissionShader(device);
  // 透射率每个像素只需要一个f32值
  const transmissionBuffer = createBuffer(device, width * height * 4, 'SpatialAdaptiveTransmissionBuffer'); // 4 bytes per f32
  
  const uniformBuffer = device.createBuffer({
    label: 'SpatialAdaptiveTransmissionUniformBuffer',
    size: 44, // 11 * f32 (10个值 + 1个填充，确保16字节对齐)
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  });
  
  const uniformData = new Float32Array([
    width, height, atmosphericLight, userOmega, 
    userT0, omegaAdjustRange, t0AdjustRange, hazeWeight, atmosphericWeight, adaptiveStrength, 0.0 // 填充值
  ]);
  device.queue.writeBuffer(uniformBuffer, 0, uniformData);
  
  const pipeline = device.createComputePipeline({
    label: 'SpatialAdaptiveTransmissionPipeline',
    layout: 'auto',
    compute: { module: shader, entryPoint: 'estimateSpatialAdaptiveTransmission' }
  });
  
  const bindGroup = device.createBindGroup({
    label: 'SpatialAdaptiveTransmissionBindGroup',
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniformBuffer } },
      { binding: 1, resource: { buffer: darkChannelBuffer } },
      { binding: 2, resource: { buffer: transmissionBuffer } }
    ]
  });
  
  const commandEncoder = device.createCommandEncoder();
  const computePass = commandEncoder.beginComputePass();
  computePass.setPipeline(pipeline);
  computePass.setBindGroup(0, bindGroup);
  computePass.dispatchWorkgroups(Math.ceil(width * height / 256));
  computePass.end();
  
  device.queue.submit([commandEncoder.finish()]);
  
  // 确保计算完成
  await device.queue.onSubmittedWorkDone();
  
  return transmissionBuffer;
};

/**
 * 恢复无雾图像 (WebGPU版本，改进版支持分别的RGB大气光)
 * @param {GPUDevice} device - WebGPU设备
 * @param {GPUTexture} inputTexture - 输入纹理
 * @param {GPUBuffer} transmissionBuffer - 透射率缓冲区
 * @param {Object} atmosphericLight - 大气光值对象，包含r, g, b, luminance
 * @param {number} width - 图像宽度
 * @param {number} height - 图像高度
 * @param {number} t0 - 最小透射率阈值
 * @returns {Promise<GPUBuffer>} 去雾后的缓冲区
 */
export const recoverImageGPU = async (device, inputTexture, transmissionBuffer, atmosphericLight, width, height, t0 = 0.1) => {
  console.log(`开始图像恢复: ${width}x${height}, 大气光: ${JSON.stringify(atmosphericLight)}, t0: ${t0}`);
  
  // 验证输入纹理数据
  const testTextureBuffer = device.createBuffer({
    size: 32, // 读取前8个像素
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
  });
  
  // 使用与写入时相同的bytesPerRow对齐
  const testBytesPerRow = Math.ceil(2 * 4 / 256) * 256; // 2个像素，每个像素4字节
  
  const testTextureCommandEncoder = device.createCommandEncoder();
  testTextureCommandEncoder.copyTextureToBuffer(
    { texture: inputTexture },
    { buffer: testTextureBuffer, bytesPerRow: testBytesPerRow },
    { width: 2, height: 1 }
  );
  device.queue.submit([testTextureCommandEncoder.finish()]);
  
  await testTextureBuffer.mapAsync(GPUMapMode.READ);
  const testTextureRawData = testTextureBuffer.getMappedRange();
  const testTextureData = new Uint8Array(testTextureRawData.slice(0));
  testTextureBuffer.unmap();
  
  console.log('输入纹理前8个字节:', testTextureData);
  
  // 验证透射率缓冲区数据
  const testTransmissionBuffer = device.createBuffer({
    size: 32, // 读取前8个f32值
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
  });
  
  const testTransmissionCommandEncoder = device.createCommandEncoder();
  testTransmissionCommandEncoder.copyBufferToBuffer(transmissionBuffer, 0, testTransmissionBuffer, 0, 32);
  device.queue.submit([testTransmissionCommandEncoder.finish()]);
  
  await testTransmissionBuffer.mapAsync(GPUMapMode.READ);
  const testTransmissionRawData = testTransmissionBuffer.getMappedRange();
  const testTransmissionData = new Float32Array(testTransmissionRawData.slice(0));
  testTransmissionBuffer.unmap();
  
  console.log('透射率缓冲区前8个f32值:', testTransmissionData);
  
  const shader = createRecoverImageShader(device);
  const outputBuffer = device.createBuffer({
    size: width * height * 4 * 4, // 每个像素4个f32值，每个f32是4字节
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST
  });
  
  console.log(`创建输出缓冲区: ${outputBuffer.size} 字节`);
  
  // 初始化输出缓冲区为0
  const initData = new Float32Array(width * height * 4);
  device.queue.writeBuffer(outputBuffer, 0, initData);
  
  const uniformBuffer = device.createBuffer({
    size: 32, // 8 * f32 (7个值 + 1个填充，确保32字节对齐)
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
  });
  
  // 处理大气光值，支持兼容旧版本
  let atmosphericLightR, atmosphericLightG, atmosphericLightB, atmosphericLightLuminance;
  
  if (typeof atmosphericLight === 'object' && atmosphericLight.r !== undefined) {
    // 新版本：分别的RGB大气光
    atmosphericLightR = atmosphericLight.r;
    atmosphericLightG = atmosphericLight.g;
    atmosphericLightB = atmosphericLight.b;
    atmosphericLightLuminance = atmosphericLight.luminance;
  } else {
    // 兼容旧版本：使用单一大气光值
    const singleAtmosphericLight = atmosphericLight;
    atmosphericLightR = singleAtmosphericLight;
    atmosphericLightG = singleAtmosphericLight;
    atmosphericLightB = singleAtmosphericLight;
    atmosphericLightLuminance = singleAtmosphericLight;
  }
  
  // 修复uniform数据格式：全部使用f32
  const uniformData = new Float32Array([
    width, height, atmosphericLightR, atmosphericLightG, 
    atmosphericLightB, atmosphericLightLuminance, t0
  ]);
  device.queue.writeBuffer(uniformBuffer, 0, uniformData);
  
  console.log('Uniform数据:', uniformData);
  
  const pipeline = device.createComputePipeline({
    label: 'RecoverImagePipeline',
    layout: 'auto',
    compute: { module: shader, entryPoint: 'recoverImage' }
  });
  
  // 使用pipeline的getBindGroupLayout来创建兼容的BindGroup
  const bindGroup = device.createBindGroup({
    label: 'RecoverImageBindGroup',
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniformBuffer } },
      { binding: 1, resource: inputTexture.createView() },
      { binding: 2, resource: { buffer: transmissionBuffer } },
      { binding: 3, resource: { buffer: outputBuffer } }
    ]
  });
  
  const commandEncoder = device.createCommandEncoder();
  const computePass = commandEncoder.beginComputePass();
  computePass.setPipeline(pipeline);
  computePass.setBindGroup(0, bindGroup);
  
  const workgroupX = Math.ceil(width / 8);
  const workgroupY = Math.ceil(height / 8);
  console.log(`调度工作组: ${workgroupX}x${workgroupY}`);
  
  computePass.dispatchWorkgroups(workgroupX, workgroupY);
  computePass.end();
  
  device.queue.submit([commandEncoder.finish()]);
  
  // 确保计算完成
  await device.queue.onSubmittedWorkDone();
  
  console.log('GPU计算完成，检查输出缓冲区...');
  
  // 验证输出缓冲区是否被写入
  const testBuffer = device.createBuffer({
    size: 32, // 读取前8个f32值（2个像素）
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
  });
  
  const testCommandEncoder = device.createCommandEncoder();
  testCommandEncoder.copyBufferToBuffer(outputBuffer, 0, testBuffer, 0, 32);
  device.queue.submit([testCommandEncoder.finish()]);
  
  await testBuffer.mapAsync(GPUMapMode.READ);
  const testRawData = testBuffer.getMappedRange();
  const testData = new Float32Array(testRawData.slice(0)); // 创建副本避免detached
  testBuffer.unmap();
  
  console.log('前8个f32值:', testData);
  console.log('第一个像素RGBA:', testData.slice(0, 4));
  
  return outputBuffer;
}; 