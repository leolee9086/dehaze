/**
 * 简化版WebGPU图像去雾算法实现
 * 基于暗通道先验(Dark Channel Prior)的高性能去雾算法
 * 使用WebGPU进行GPU加速计算
 * @author 织
 */

// 导入所有模块
import { getWebGPUAdapter, initializeWebGPUDevice } from './webgpu-device.js';
import { imageDataToTexture, bufferToImageData } from './image-utils.js';
import { 
  computeDarkChannelGPU, 
  estimateAtmosphericLight, 
  estimateTransmissionGPU, 
  estimateSpatialAdaptiveTransmissionGPU, 
  recoverImageGPU 
} from './dehazing-core.js';
import { detectHazeAndAdapt } from './haze-detection.js';

/**
 * 简化版WebGPU主去雾函数
 * @param {ImageData} imageData - 输入图像数据
 * @param {Object} options - 算法参数
 * @param {number} options.windowSize - 暗通道窗口大小，默认为15
 * @param {number} options.topRatio - 大气光估计比例，默认为0.1
 * @param {number} options.omega - 去雾强度，默认为0.95
 * @param {number} options.t0 - 最小透射率阈值，默认为0.1
 * @param {boolean} options.adaptiveMode - 是否启用自适应模式，默认为false
 * @param {boolean} options.spatialAdaptiveMode - 是否启用空间自适应模式，默认为false
 * @param {number} options.adaptiveStrength - 自适应调整强度，默认为1.0
 * @param {Object} options.adaptiveOptions - 自适应参数选项
 * @returns {Promise<Object>} 去雾结果，包含图像数据和自适应信息
 */
export const dehazeImageWebGPUSimple = async (imageData, options = {}) => {
  const {
    windowSize = 15,
    topRatio = 0.1,
    omega = 0.95,
    t0 = 0.1,
    adaptiveMode = false,
    spatialAdaptiveMode = false,
    adaptiveStrength = 1.0,
    adaptiveOptions = {}
  } = options;
  
  // 验证输入数据
  if (!imageData || !imageData.data || imageData.data.length === 0) {
    throw new Error('输入图像数据无效');
  }
  
  const { width, height } = imageData;
  console.log(`处理图像: ${width}x${height}, 数据长度: ${imageData.data.length}`);
  
  // 获取WebGPU设备
  const adapter = await getWebGPUAdapter();
  const device = await initializeWebGPUDevice(adapter);
  
  try {
    // 步骤1: 将ImageData转换为纹理
    const inputTexture = await imageDataToTexture(device, imageData);
    console.log('输入纹理创建成功');
    
    // 步骤2: 计算暗通道
    const darkChannelBuffer = await computeDarkChannelGPU(device, inputTexture, width, height, windowSize);
    console.log('暗通道计算完成');
    
    // 验证暗通道计算结果
    const testDarkBuffer = device.createBuffer({
      size: 32, // 读取前8个f32值
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
    });
    
    const testDarkCommandEncoder = device.createCommandEncoder();
    testDarkCommandEncoder.copyBufferToBuffer(darkChannelBuffer, 0, testDarkBuffer, 0, 32);
    device.queue.submit([testDarkCommandEncoder.finish()]);
    
    await testDarkBuffer.mapAsync(GPUMapMode.READ);
    const testDarkRawData = testDarkBuffer.getMappedRange();
    const testDarkData = new Float32Array(testDarkRawData.slice(0));
    testDarkBuffer.unmap();
    
    console.log('暗通道缓冲区前8个f32值:', testDarkData);
    
    // 步骤3: 估计大气光 (使用CPU版本简化)
    const readBuffer = device.createBuffer({
      size: width * height * 4, // f32数据，每个像素4字节
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
    });
    
    const commandEncoder = device.createCommandEncoder();
    commandEncoder.copyBufferToBuffer(darkChannelBuffer, 0, readBuffer, 0, width * height * 4);
    device.queue.submit([commandEncoder.finish()]);
    
    await readBuffer.mapAsync(GPUMapMode.READ);
    const rawDarkData = readBuffer.getMappedRange();
    const darkChannelArray = new Float32Array(rawDarkData.slice(0)); // 创建副本避免detached
    readBuffer.unmap();
    
    // 转换为Uint8ClampedArray用于CPU处理
    const darkChannelUint8 = new Uint8ClampedArray(width * height);
    for (let i = 0; i < width * height; i++) {
      darkChannelUint8[i] = Math.round(darkChannelArray[i] * 255);
    }
    
    console.log('暗通道转换后的前8个u8值:', darkChannelUint8.slice(0, 8));
    
    const atmosphericLight = estimateAtmosphericLight(imageData, darkChannelUint8, topRatio);
    console.log(`大气光估计完成: ${atmosphericLight}`);
    
    // 改进：使用分别的RGB大气光估计
    const atmosphericLightRGB = estimateAtmosphericLight(imageData, darkChannelUint8, topRatio, 'all');
    console.log(`RGB大气光估计完成:`, atmosphericLightRGB);
    
    // 步骤3.5: 自适应雾强度检测和omega、t0计算
    let finalOmega = omega;
    let finalT0 = t0;
    let adaptiveInfo = null;
    
    if (adaptiveMode) {
      console.log('启用自适应模式，开始雾强度检测...');
      adaptiveInfo = detectHazeAndAdapt(darkChannelArray, atmosphericLightRGB.luminance, width, height, omega, t0, {
        ...adaptiveOptions,
        adaptiveStrength
      });
      finalOmega = adaptiveInfo.omega;
      finalT0 = adaptiveInfo.t0;
      console.log(`自适应omega计算完成: ${finalOmega.toFixed(3)} (原始: ${omega}, 强度: ${adaptiveStrength})`);
      console.log(`自适应t0计算完成: ${finalT0.toFixed(3)} (原始: ${t0})`);
      console.log(`原始自适应因子: ${(adaptiveInfo.adaptiveFactor * 100).toFixed(1)}%`);
      console.log(`调整后自适应因子: ${(adaptiveInfo.adjustedAdaptiveFactor * 100).toFixed(1)}%`);
      console.log(`雾强度检测结果: ${adaptiveInfo.description}`);
    } else {
      console.log(`使用固定omega参数: ${omega}`);
      console.log(`使用固定t0参数: ${t0}`);
    }
    
    // 步骤4: 估计透射率图
    let transmissionBuffer;
    if (spatialAdaptiveMode) {
      console.log('启用空间自适应模式，开始逐像素自适应透射率估计...');
      transmissionBuffer = await estimateSpatialAdaptiveTransmissionGPU(device, darkChannelBuffer, atmosphericLightRGB.luminance, width, height, finalOmega, t0, {
        ...adaptiveOptions,
        adaptiveStrength
      });
      console.log('空间自适应透射率估计完成');
    } else {
      transmissionBuffer = await estimateTransmissionGPU(device, darkChannelBuffer, atmosphericLightRGB.luminance, width, height, finalOmega);
    console.log('透射率估计完成');
    }
    
    // 步骤5: 恢复无雾图像
    console.log('开始图像恢复...');
    
    // 空间自适应模式下，图像恢复也使用空间自适应的t0
    if (spatialAdaptiveMode) {
      // 空间自适应模式下，t0已经在透射率估计阶段被调整了
      // 这里使用一个保守的t0值，因为透射率已经包含了空间自适应调整
      finalT0 = Math.max(t0 * 0.8, 0.05); // 稍微降低t0，因为透射率已经自适应调整了
      console.log(`空间自适应模式，使用调整后的t0: ${finalT0.toFixed(3)} (原始: ${t0})`);
    }
    
    const outputBuffer = await recoverImageGPU(device, inputTexture, transmissionBuffer, atmosphericLightRGB, width, height, finalT0);
    console.log('图像恢复完成，输出缓冲区大小:', outputBuffer.size, '预期大小:', width * height * 4 * 4);
    
    // 步骤6: 将缓冲区转换为ImageData
    console.log('开始转换缓冲区到ImageData...');
    const result = await bufferToImageData(device, outputBuffer, width, height);
    console.log('缓冲区转换完成，结果数据长度:', result.data.length);
    
    // 返回结果对象，包含图像数据和自适应信息
    return {
      imageData: result,
      adaptiveInfo,
      originalOmega: omega,
      finalOmega: finalOmega,
      atmosphericLight: atmosphericLightRGB,
      spatialAdaptiveMode
    };
  } catch (error) {
    console.error('WebGPU处理过程中出错:', error);
    throw error;
  }
};

/**
 * 批量处理多张图像 (简化版WebGPU版本)
 * @param {ImageData[]} imageDataArray - 图像数据数组
 * @param {Object} options - 算法参数
 * @returns {Promise<Object[]>} 去雾后的结果数组，每个元素包含图像数据和自适应信息
 */
export const batchDehazeWebGPUSimple = async (imageDataArray, options = {}) => {
  const results = [];
  for (const imageData of imageDataArray) {
    const result = await dehazeImageWebGPUSimple(imageData, options);
    results.push(result);
  }
  return results;
}; 