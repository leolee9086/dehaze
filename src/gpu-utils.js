/**
 * GPU工具模块
 * 包含纹理和缓冲区的创建工具函数
 * @author 织
 */

/**
 * 创建纹理
 * @param {GPUDevice} device - WebGPU设备
 * @param {number} width - 纹理宽度
 * @param {number} height - 纹理高度
 * @param {string} format - 纹理格式
 * @param {string} usage - 使用方式
 * @returns {GPUTexture} 纹理对象
 */
export const createTexture = (device, width, height, format = 'rgba8unorm', usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT) => {
  return device.createTexture({
    size: { width, height },
    format,
    usage
  });
};

/**
 * 创建缓冲区
 * @param {GPUDevice} device - WebGPU设备
 * @param {number} size - 缓冲区大小
 * @param {string} label - 缓冲区标签
 * @param {string} usage - 使用方式
 * @returns {GPUBuffer} 缓冲区对象
 */
export const createBuffer = (device, size, label = '', usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC) => {
  return device.createBuffer({
    label,
    size,
    usage
  });
}; 