/**
 * WebGPU设备管理模块
 * 负责WebGPU适配器和设备的初始化
 * @author 织
 */

/**
 * 获取WebGPU适配器
 * @returns {Promise<GPUAdapter>} GPU适配器
 */
export const getWebGPUAdapter = async () => {
  if (!navigator.gpu) {
    throw new Error('WebGPU不可用');
  }
  
  const adapter = await navigator.gpu.requestAdapter({
    powerPreference: 'high-performance'
  });
  
  if (!adapter) {
    throw new Error('无法获取WebGPU适配器');
  }
  
  return adapter;
};

/**
 * 初始化WebGPU设备
 * @param {GPUAdapter} adapter - GPU适配器
 * @returns {Promise<GPUDevice>} WebGPU设备
 */
export const initializeWebGPUDevice = async (adapter) => {
  if (!adapter) {
    throw new Error('WebGPU适配器不可用');
  }
  
  const device = await adapter.requestDevice({
    requiredFeatures: [],
    requiredLimits: {
      maxStorageBufferBindingSize: 1024 * 1024 * 1024, // 1GB
      maxBufferSize: 1024 * 1024 * 1024, // 1GB
    }
  });
  
  return device;
}; 