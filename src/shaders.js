/**
 * WebGPU着色器模块
 * 包含去雾算法所需的所有着色器代码
 * @author 织
 */

/**
 * 创建计算暗通道的着色器模块
 * @param {GPUDevice} device - WebGPU设备
 * @returns {GPUShaderModule} 着色器模块
 */
export const createDarkChannelShader = (device) => {
  return device.createShaderModule({
    label: 'DarkChannelShader',
    code: `
      struct Uniforms {
        width: f32,
        height: f32,
        windowSize: f32,
      }
      
      @group(0) @binding(0) var<uniform> uniforms: Uniforms;
      @group(0) @binding(1) var inputTexture: texture_2d<f32>;
      @group(0) @binding(2) var<storage, read_write> outputBuffer: array<f32>;
      
      @compute @workgroup_size(8, 8)
      fn computeDarkChannel(@builtin(global_invocation_id) globalId: vec3<u32>) {
        let x = globalId.x;
        let y = globalId.y;
        
        if (f32(x) >= uniforms.width || f32(y) >= uniforms.height) {
          return;
        }
        
        let halfWindow = u32(uniforms.windowSize / 2.0);
        var minValue: f32 = 1.0;
        
        for (var wy = max(0u, y - halfWindow); wy <= min(u32(uniforms.height - 1.0), y + halfWindow); wy++) {
          for (var wx = max(0u, x - halfWindow); wx <= min(u32(uniforms.width - 1.0), x + halfWindow); wx++) {
            // 移除Y坐标翻转，直接使用原始坐标
            let pixel = textureLoad(inputTexture, vec2<i32>(i32(wx), i32(wy)), 0);
            // rgba8unorm格式已经返回0-1范围的f32值
            let minChannel = min(min(pixel.r, pixel.g), pixel.b);
            minValue = min(minValue, minChannel);
          }
        }
        
        let outputIndex = u32(f32(y) * uniforms.width + f32(x));
        outputBuffer[outputIndex] = minValue;
      }
    `
  });
};

/**
 * 创建估计透射率的着色器模块
 * @param {GPUDevice} device - WebGPU设备
 * @returns {GPUShaderModule} 着色器模块
 */
export const createTransmissionShader = (device) => {
  return device.createShaderModule({
    label: 'TransmissionShader',
    code: `
      struct Uniforms {
        width: f32,
        height: f32,
        atmosphericLight: f32,
        omega: f32,
      }
      
      @group(0) @binding(0) var<uniform> uniforms: Uniforms;
      @group(0) @binding(1) var<storage, read> darkChannelBuffer: array<f32>;
      @group(0) @binding(2) var<storage, read_write> transmissionBuffer: array<f32>;
      
      @compute @workgroup_size(256)
      fn estimateTransmission(@builtin(global_invocation_id) globalId: vec3<u32>) {
        let pixelIndex = globalId.x;
        let totalPixels = u32(uniforms.width * uniforms.height);
        
        if (pixelIndex >= totalPixels) {
          return;
        }
        
        let darkValue = darkChannelBuffer[pixelIndex];
        let transmission = 1.0 - uniforms.omega * (darkValue / uniforms.atmosphericLight);
        transmissionBuffer[pixelIndex] = transmission;
      }
    `
  });
};

/**
 * 创建空间自适应透射率估计着色器模块
 * @param {GPUDevice} device - WebGPU设备
 * @returns {GPUShaderModule} 着色器模块
 */
export const createSpatialAdaptiveTransmissionShader = (device) => {
  return device.createShaderModule({
    label: 'SpatialAdaptiveTransmissionShader',
    code: `
      struct Uniforms {
        width: f32,
        height: f32,
        atmosphericLight: f32,
        userOmega: f32,
        userT0: f32,
        omegaAdjustRange: f32,
        t0AdjustRange: f32,
        hazeWeight: f32,
        atmosphericWeight: f32,
        adaptiveStrength: f32,
        _padding: f32, // 填充字段，确保16字节对齐
      }
      
      @group(0) @binding(0) var<uniform> uniforms: Uniforms;
      @group(0) @binding(1) var<storage, read> darkChannelBuffer: array<f32>;
      @group(0) @binding(2) var<storage, read_write> transmissionBuffer: array<f32>;
      
      // 计算空间自适应omega和t0的函数
      fn computeSpatialAdaptiveParameters(darkValue: f32) -> vec2<f32> {
        // 基于暗通道值计算雾强度因子
        let hazeFactor = min(1.0, darkValue * 1.5);
        
        // 基于大气光调整因子
        let atmosphericFactor = min(1.0, uniforms.atmosphericLight * 1.2);
        
        // 基于暗通道值计算对比度因子 - 修复：雾越浓的地方需要更强的去雾
        let contrastFactor = min(1.0, darkValue * 1.2);
        
        // 综合计算自适应因子
        let adaptiveFactor = 
          uniforms.hazeWeight * hazeFactor +
          uniforms.atmosphericWeight * atmosphericFactor +
          (1.0 - uniforms.hazeWeight - uniforms.atmosphericWeight) * contrastFactor;
        
        // 应用自适应强度调整 - 使用更有效的方法
        var adjustedAdaptiveFactor: f32;
        if (uniforms.adaptiveStrength < 1.0) {
          // 保守模式：减弱自适应效果
          adjustedAdaptiveFactor = adaptiveFactor * uniforms.adaptiveStrength;
        } else if (uniforms.adaptiveStrength > 1.0) {
          // 激进模式：增强自适应效果
          var enhancement = uniforms.adaptiveStrength - 1.0;
          adjustedAdaptiveFactor = min(1.0, adaptiveFactor + enhancement * 0.3);
        } else {
          // 标准模式
          adjustedAdaptiveFactor = adaptiveFactor;
        }
        
        // 基于用户设置的omega进行自适应调整
        let omegaAdjustment = uniforms.omegaAdjustRange * adjustedAdaptiveFactor;
        let adaptiveOmega = uniforms.userOmega + omegaAdjustment;
        
        // 基于用户设置的t0进行自适应调整
        let t0Adjustment = uniforms.t0AdjustRange * adjustedAdaptiveFactor;
        let adaptiveT0 = uniforms.userT0 + t0Adjustment;
        
        // 限制在有效范围内
        return vec2<f32>(
          clamp(adaptiveOmega, 0.1, 0.99),
          clamp(adaptiveT0, 0.01, 0.3)
        );
      }
      
      @compute @workgroup_size(256)
      fn estimateSpatialAdaptiveTransmission(@builtin(global_invocation_id) globalId: vec3<u32>) {
        let pixelIndex = globalId.x;
        let totalPixels = u32(uniforms.width * uniforms.height);
        
        if (pixelIndex >= totalPixels) {
          return;
        }
        
        let darkValue = darkChannelBuffer[pixelIndex];
        
        // 计算该像素位置的自适应参数
        let adaptiveParams = computeSpatialAdaptiveParameters(darkValue);
        let adaptiveOmega = adaptiveParams.x;
        let adaptiveT0 = adaptiveParams.y;
        
        // 使用自适应omega计算透射率
        var transmission = 1.0 - adaptiveOmega * (darkValue / uniforms.atmosphericLight);
        
        // 限制透射率最小值
        transmission = max(transmission, adaptiveT0);
        transmissionBuffer[pixelIndex] = transmission;
      }
    `
  });
};

/**
 * 创建恢复图像的着色器模块
 * @param {GPUDevice} device - WebGPU设备
 * @returns {GPUShaderModule} 着色器模块
 */
export const createRecoverImageShader = (device) => {
  return device.createShaderModule({
    label: 'RecoverImageShader',
    code: `
      struct Uniforms {
        width: f32,
        height: f32,
        atmosphericLight: f32,
        t0: f32,
      }
      
      @group(0) @binding(0) var<uniform> uniforms: Uniforms;
      @group(0) @binding(1) var inputTexture: texture_2d<f32>;
      @group(0) @binding(2) var<storage, read> transmissionBuffer: array<f32>;
      @group(0) @binding(3) var<storage, read_write> outputBuffer: array<f32>;
      
      @compute @workgroup_size(8, 8)
      fn recoverImage(@builtin(global_invocation_id) globalId: vec3<u32>) {
        let x = globalId.x;
        let y = globalId.y;
        
        if (f32(x) >= uniforms.width || f32(y) >= uniforms.height) {
          return;
        }
        
        // 移除Y坐标翻转，直接使用原始坐标
        let pos = vec2<i32>(i32(x), i32(y));
        let pixel = textureLoad(inputTexture, pos, 0);
        
        // rgba8unorm格式已经返回0-1范围的f32值
        let r = pixel.r;
        let g = pixel.g;
        let b = pixel.b;
        let a = pixel.a;
        
        let transmission = max(transmissionBuffer[u32(f32(y) * uniforms.width + f32(x))], uniforms.t0);
        
        let recoveredR = (r - uniforms.atmosphericLight) / transmission + uniforms.atmosphericLight;
        let recoveredG = (g - uniforms.atmosphericLight) / transmission + uniforms.atmosphericLight;
        let recoveredB = (b - uniforms.atmosphericLight) / transmission + uniforms.atmosphericLight;
        
        let outputIndex = u32(f32(y) * uniforms.width + f32(x)) * 4u;
        // 直接写入f32值，不转换为u32
        outputBuffer[outputIndex] = clamp(recoveredR, 0.0, 1.0);
        outputBuffer[outputIndex + 1u] = clamp(recoveredG, 0.0, 1.0);
        outputBuffer[outputIndex + 2u] = clamp(recoveredB, 0.0, 1.0);
        outputBuffer[outputIndex + 3u] = a;
      }
    `
  });
}; 