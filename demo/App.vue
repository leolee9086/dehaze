<template>
  <div class="app">
    <!-- 顶部工具栏 -->
    <header class="toolbar">
      <div class="toolbar-left">
        <h1 class="app-title">WebGPU图像去雾工具</h1>
      </div>
      <div class="toolbar-center">
        <button 
          class="toolbar-btn"
          @click="triggerFileInput"
          :disabled="isProcessing"
        >
          <span class="icon">📁</span>
          打开图片
        </button>
        <button 
          class="toolbar-btn primary"
          @click="handleProcessImage" 
          :disabled="!selectedImage || isProcessing"
        >
          <span class="icon">⚡</span>
          {{ isProcessing ? '处理中...' : '应用去雾' }}
        </button>
        <button 
          class="toolbar-btn"
          @click="resetImage"
          :disabled="!selectedImage || isProcessing"
        >
          <span class="icon">🔄</span>
          重置
        </button>
      </div>
      <div class="toolbar-right">
        <div class="status">
          {{ statusMessage }}
        </div>
      </div>
    </header>

    <!-- 主界面 -->
    <div class="main-content">
      <!-- 左侧面板 - 工具和参数 -->
      <aside class="sidebar">
        <div class="panel">
          <h3 class="panel-title">WebGPU去雾参数</h3>
          
          <!-- 自适应模式开关 -->
          <div class="control-item">
            <div class="control-header">
              <label>
                <input 
                  type="checkbox" 
                  v-model="params.adaptiveMode"
                  :disabled="isProcessing"
                  style="margin-right: 8px;"
                />
                全局自适应模式
              </label>
            </div>
            <div class="control-hint" v-if="params.adaptiveMode">
              根据整体雾强度自动调整参数
            </div>
          </div>
          
          <!-- 空间自适应模式开关 -->
          <div class="control-item">
            <div class="control-header">
              <label>
                <input 
                  type="checkbox" 
                  v-model="params.spatialAdaptiveMode"
                  :disabled="isProcessing"
                  style="margin-right: 8px;"
                />
                空间自适应模式
              </label>
            </div>
            <div class="control-hint" v-if="params.spatialAdaptiveMode">
              根据每个位置的雾强度分布调整参数
            </div>
          </div>
          
          <!-- 自适应调整强度 -->
          <div v-if="params.adaptiveMode || params.spatialAdaptiveMode" class="control-item">
            <div class="control-header">
              <label>自适应调整强度</label>
              <span class="value">{{ params.adaptiveStrength }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.adaptiveStrength" 
              min="0.5" 
              max="2.0" 
              step="0.1"
              :disabled="isProcessing"
            />
            <div class="control-hint">
              {{ getAdaptiveStrengthDescription() }}
            </div>
          </div>
          
          <!-- 手动参数设置 -->
          <div class="control-item">
            <div class="control-header">
              <label>去雾强度</label>
              <span class="value">{{ params.omega }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.omega" 
              min="0.0" 
              max="1" 
              step="0.01"
              :disabled="isProcessing"
            />
            <div class="control-hint">控制去雾的强度</div>
          </div>

          <div class="control-item">
            <div class="control-header">
              <label>雾浓度参考值</label>
              <span class="value">{{ params.t0 }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.t0" 
              min="0.05" 
              max="1.1" 
              step="0.01"
              :disabled="isProcessing"
            />
            <div class="control-hint">预设雾浓度阈值，防止过度去雾</div>
          </div>

          <!-- 暗通道窗口大小 -->
          <div class="control-item">
            <div class="control-header">
              <label>暗通道窗口大小</label>
              <span class="value">{{ params.windowSize }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.windowSize" 
              min="1" 
              max="31" 
              step="2"
              :disabled="isProcessing"
            />
            <div class="control-hint">暗通道计算的窗口大小，影响细节保留</div>
          </div>

          <!-- 大气光估计比例 -->
          <div class="control-item">
            <div class="control-header">
              <label>大气光估计比例</label>
              <span class="value">{{ params.topRatio }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.topRatio" 
              min="0.01" 
              max="0.5" 
              step="0.01"
              :disabled="isProcessing"
            />
            <div class="control-hint">用于估计大气光的像素比例</div>
          </div>
        </div>

        <!-- 图像增强选项 -->
        <div class="panel">
          <h3 class="panel-title">图像增强选项</h3>
          
          <!-- 增强功能开关 -->
          <div class="control-item">
            <div class="control-header">
              <label>
                <input 
                  type="checkbox" 
                  v-model="params.enhancementOptions.enableEnhancement"
                  :disabled="isProcessing"
                  style="margin-right: 8px;"
                />
                启用饱和度和对比度增强
              </label>
            </div>
            <div class="control-hint" v-if="params.enhancementOptions.enableEnhancement">
              对去雾后的图像进行饱和度和对比度增强
            </div>
          </div>
          
          <!-- 饱和度增强 -->
          <div v-if="params.enhancementOptions.enableEnhancement" class="control-item">
            <div class="control-header">
              <label>饱和度增强</label>
              <span class="value">{{ params.enhancementOptions.saturationEnhancement }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.enhancementOptions.saturationEnhancement" 
              min="0.0" 
              max="2.0" 
              step="0.1"
              :disabled="isProcessing"
            />
            <div class="control-hint">
              {{ getSaturationDescription() }}
            </div>
          </div>
          
          <!-- 对比度增强 -->
          <div v-if="params.enhancementOptions.enableEnhancement" class="control-item">
            <div class="control-header">
              <label>对比度增强</label>
              <span class="value">{{ params.enhancementOptions.contrastEnhancement }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.enhancementOptions.contrastEnhancement" 
              min="0.5" 
              max="2.0" 
              step="0.1"
              :disabled="isProcessing"
            />
            <div class="control-hint">
              {{ getContrastDescription() }}
            </div>
          </div>
          
          <!-- 明度增强 -->
          <div v-if="params.enhancementOptions.enableEnhancement" class="control-item">
            <div class="control-header">
              <label>明度增强</label>
              <span class="value">{{ params.enhancementOptions.brightnessEnhancement }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.enhancementOptions.brightnessEnhancement" 
              min="0.5" 
              max="2.0" 
              step="0.1"
              :disabled="isProcessing"
            />
            <div class="control-hint">
              {{ getBrightnessDescription() }}
            </div>
          </div>
        </div>

        <!-- 自适应参数高级设置 -->
        <div v-if="params.adaptiveMode || params.spatialAdaptiveMode" class="panel">
          <h3 class="panel-title">自适应参数高级设置</h3>
          
          <!-- Omega调整范围 -->
          <div class="control-item">
            <div class="control-header">
              <label>Omega调整范围</label>
              <span class="value">{{ params.adaptiveOptions.omegaAdjustRange }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.adaptiveOptions.omegaAdjustRange" 
              min="0.05" 
              max="0.5" 
              step="0.01"
              :disabled="isProcessing"
            />
            <div class="control-hint">自适应模式下omega的调整范围</div>
          </div>

          <!-- T0调整范围 -->
          <div class="control-item">
            <div class="control-header">
              <label>T0调整范围</label>
              <span class="value">{{ params.adaptiveOptions.t0AdjustRange }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.adaptiveOptions.t0AdjustRange" 
              min="0.01" 
              max="0.2" 
              step="0.01"
              :disabled="isProcessing"
            />
            <div class="control-hint">自适应模式下t0的调整范围</div>
          </div>

          <!-- 雾强度权重 -->
          <div class="control-item">
            <div class="control-header">
              <label>雾强度权重</label>
              <span class="value">{{ params.adaptiveOptions.hazeWeight }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.adaptiveOptions.hazeWeight" 
              min="0.1" 
              max="0.9" 
              step="0.1"
              :disabled="isProcessing"
            />
            <div class="control-hint">雾强度在自适应计算中的权重</div>
          </div>

          <!-- 大气光权重 -->
          <div class="control-item">
            <div class="control-header">
              <label>大气光权重</label>
              <span class="value">{{ params.adaptiveOptions.atmosphericWeight }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.adaptiveOptions.atmosphericWeight" 
              min="0.1" 
              max="0.9" 
              step="0.1"
              :disabled="isProcessing"
            />
            <div class="control-hint">大气光在自适应计算中的权重</div>
          </div>
        </div>
        
        <!-- 雾强度检测结果 -->
        <div v-if="hazeDetectionResult" class="panel">
          <h3 class="panel-title">雾强度检测</h3>
          <div class="haze-info">
            <div class="haze-description">{{ hazeDetectionResult.description }}</div>
            <div class="haze-stats">
              <div class="stat-item">
                <span class="stat-label">雾强度等级:</span>
                <span class="stat-value">{{ Math.round(hazeDetectionResult.hazeLevel * 100) }}%</span>
              </div>
              <div class="stat-item" v-if="processingResult && !processingResult.spatialAdaptiveMode">
                <span class="stat-label">自适应ω:</span>
                <span class="stat-value">{{ hazeDetectionResult.omega.toFixed(3) }}</span>
              </div>
              <div class="stat-item" v-if="processingResult && processingResult.spatialAdaptiveMode">
                <span class="stat-label">空间自适应:</span>
                <span class="stat-value">已启用</span>
              </div>
              <div class="stat-item" v-if="hazeDetectionResult.adaptiveFactor !== undefined">
                <span class="stat-label">原始因子:</span>
                <span class="stat-value">{{ (hazeDetectionResult.adaptiveFactor * 100).toFixed(1) }}%</span>
              </div>
              <div class="stat-item" v-if="hazeDetectionResult.adjustedAdaptiveFactor !== undefined">
                <span class="stat-label">调整后因子:</span>
                <span class="stat-value">{{ (hazeDetectionResult.adjustedAdaptiveFactor * 100).toFixed(1) }}%</span>
              </div>
              <div class="stat-item">
                <span class="stat-label">大气光值:</span>
                <span class="stat-value">{{ (hazeDetectionResult.stats.atmosphericLight * 255).toFixed(0) }}</span>
              </div>
              <div class="stat-item">
                <span class="stat-label">对比度比率:</span>
                <span class="stat-value">{{ (hazeDetectionResult.stats.contrastRatio * 100).toFixed(1) }}%</span>
              </div>
            </div>
          </div>
        </div>

        <!-- RGB大气光检测结果 -->
        <div v-if="processingResult && processingResult.atmosphericLight" class="panel">
          <h3 class="panel-title">RGB大气光检测</h3>
          <div class="atmospheric-light-info">
            <div class="stat-item">
              <span class="stat-label">红色通道:</span>
              <span class="stat-value">{{ (processingResult.atmosphericLight.r * 255).toFixed(0) }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">绿色通道:</span>
              <span class="stat-value">{{ (processingResult.atmosphericLight.g * 255).toFixed(0) }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">蓝色通道:</span>
              <span class="stat-value">{{ (processingResult.atmosphericLight.b * 255).toFixed(0) }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">亮度通道:</span>
              <span class="stat-value">{{ (processingResult.atmosphericLight.luminance * 255).toFixed(0) }}</span>
            </div>
            <div class="stat-item">
              <span class="stat-label">色彩平衡:</span>
              <span class="stat-value">{{ getColorBalanceDescription(processingResult.atmosphericLight) }}</span>
            </div>
          </div>
        </div>

        <div class="panel">
          <h3 class="panel-title">图像信息</h3>
          <div class="info-item" v-if="imageStats.original.width">
            <span class="info-label">尺寸:</span>
            <span class="info-value">{{ imageStats.original.width }} × {{ imageStats.original.height }}</span>
          </div>
          <div class="info-item" v-if="imageStats.original.size">
            <span class="info-label">大小:</span>
            <span class="info-value">{{ imageStats.original.size }}</span>
          </div>
          <div class="info-item" v-if="processingTime">
            <span class="info-label">处理时间:</span>
            <span class="info-value">{{ processingTime }}ms</span>
          </div>
        </div>
      </aside>

      <!-- 中央主视图 -->
      <main class="main-view">
        <!-- 拖拽上传区域 -->
        <div 
          v-if="!selectedImage"
          class="upload-area"
          :class="{ dragover: isDragOver }"
          @drop="handleDrop"
          @dragover.prevent="handleDragOver"
          @dragleave="handleDragLeave"
          @click="triggerFileInput"
        >
          <div class="upload-content">
            <div class="upload-icon">📷</div>
            <h3>拖拽图片到此处或点击选择</h3>
            <p>支持 JPG、PNG、WebP 等格式</p>
          </div>
        </div>

        <!-- 图像显示区域 -->
        <div v-else class="image-container">
          <div class="image-panel">
            <h3 class="panel-title">原始图像</h3>
            <div class="image-wrapper">
              <img 
                :src="originalImage" 
                :alt="selectedImage?.name"
                class="display-image"
              />
            </div>
          </div>

          <div class="image-panel" v-if="processedImage">
            <h3 class="panel-title">去雾结果</h3>
            <div class="image-wrapper">
              <!-- 如果是canvas对象，直接使用canvas元素 -->
              <canvas 
                v-if="isCanvasObject"
                :width="processedImage.width"
                :height="processedImage.height"
                class="display-image"
                ref="processedCanvas"
              ></canvas>
              <!-- 如果是DataURL，使用img元素 -->
              <img 
                v-else
                :src="processedImage" 
                alt="去雾后的图像"
                class="display-image"
              />
            </div>
          </div>
        </div>
      </main>

      <!-- 隐藏的文件输入框，始终存在 -->
      <input 
        ref="fileInput" 
        type="file" 
        accept="image/jpeg,image/jpg,image/png,image/webp,image/gif,image/bmp" 
        @change="handleFileSelect"
        style="display: none"
      />
    </div>

    <!-- 消息提示 -->
    <div v-if="error" class="message error">
      <span class="message-icon">❌</span>
      {{ error }}
    </div>
    <div v-if="successMessage" class="message success">
      <span class="message-icon">✅</span>
      {{ successMessage }}
    </div>
  </div>
</template>

<script setup>
import { ref, nextTick } from 'vue'
import { useImageProcessing } from './composables/useImageProcessing.js'
import { useProcessingParams } from './composables/useProcessingParams.js'
import { useFileUpload } from './composables/useFileUpload.js'

// 使用组合式函数
const {
  selectedImage,
  originalImage,
  processedImage,
  isProcessing,
  error,
  successMessage,
  processingTime,
  imageStats,
  hazeDetectionResult,
  processingResult,
  statusMessage,
  isCanvasObject,
  handleImageFile,
  processImage,
  resetImage
} = useImageProcessing()

const {
  params,
  getAdaptiveStrengthDescription,
  getSaturationDescription,
  getContrastDescription,
  getBrightnessDescription,
  getColorBalanceDescription
} = useProcessingParams()

// 错误处理包装器
const handleFileUpload = (file) => {
  try {
    handleImageFile(file)
  } catch (err) {
    error.value = err.message
  }
}

const {
  fileInput,
  isDragOver,
  triggerFileInput,
  handleFileSelect,
  handleDrop,
  handleDragOver,
  handleDragLeave
} = useFileUpload(handleFileUpload)

// Canvas引用
const processedCanvas = ref(null)

// 处理图像的函数包装器
const handleProcessImage = async () => {
  await processImage({
    windowSize: params.windowSize,
    topRatio: params.topRatio,
    omega: params.omega,
    t0: params.t0,
    adaptiveMode: params.adaptiveMode,
    spatialAdaptiveMode: params.spatialAdaptiveMode,
    adaptiveStrength: params.adaptiveStrength,
    adaptiveOptions: params.adaptiveOptions,
    enhancementOptions: params.enhancementOptions
  })

  // 在下一个tick中绘制canvas内容
  await nextTick()
  if (processedCanvas.value && processedImage.value) {
    const ctx = processedCanvas.value.getContext('2d')
    ctx.drawImage(processedImage.value, 0, 0)
  }
}
</script> 