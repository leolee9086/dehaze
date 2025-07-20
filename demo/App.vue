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
          @click="processImage" 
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
          @dragover.prevent="isDragOver = true"
          @dragleave="isDragOver = false"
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

<script>
import { ref, reactive, computed, nextTick } from 'vue'
import { dehazeImageWebGPUSimple } from '../src/dehazing-webgpu-simple.js'

export default {
  name: 'App',
  setup() {
    const processedCanvas = ref(null)
    const fileInput = ref(null)
    const selectedImage = ref(null)
    const originalImage = ref(null)
    const processedImage = ref(null)
    const isProcessing = ref(false)
    const isDragOver = ref(false)
    const error = ref('')
    const successMessage = ref('')
    const processingTime = ref(0)
    const hazeDetectionResult = ref(null)
    const processingResult = ref(null)

    const imageStats = reactive({
      original: { width: 0, height: 0, size: '0 KB' },
      processed: { width: 0, height: 0, size: '0 KB' }
    })

    const params = reactive({
      windowSize: 15, // 暗通道窗口大小
      topRatio: 0.1, // 大气光估计比例
      omega: 0.95,
      t0: 0.1,
      adaptiveMode: false, // 自适应模式
      spatialAdaptiveMode: false, // 空间自适应模式
      adaptiveStrength: 1.0, // 自适应调整强度 (0.5-2.0)
      adaptiveOptions: {
        omegaAdjustRange: 0.2,
        t0AdjustRange: 0.05,
        hazeWeight: 0.6,
        atmosphericWeight: 0.4
      },
      enhancementOptions: {
        enableEnhancement: false,
        saturationEnhancement: 1.0,
        contrastEnhancement: 1.0,
        brightnessEnhancement: 1.0  // 明度增强因子 (0.5-2.0)
      }
    })

    const statusMessage = computed(() => {
      if (isProcessing.value) return '正在处理图像...'
      if (!selectedImage.value) return '请选择图像文件'
      return '就绪'
    })

    const isCanvasObject = computed(() => {
      return processedImage.value && processedImage.value instanceof HTMLCanvasElement
    })

    const triggerFileInput = () => {
      fileInput.value.click()
    }

    const handleFileSelect = (event) => {
      const file = event.target.files[0]
      if (file) {
        handleImageFile(file)
        // 清空文件输入框，确保下次选择同一文件时也能触发change事件
        event.target.value = ''
      }
    }

    const handleDrop = (event) => {
      event.preventDefault()
      isDragOver.value = false
      
      const files = event.dataTransfer.files
      if (files.length > 0) {
        const file = files[0]
        // 检查文件类型，支持更多图片格式
        const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/bmp']
        if (validTypes.includes(file.type) || file.name.match(/\.(jpg|jpeg|png|webp|gif|bmp)$/i)) {
          handleImageFile(file)
        } else {
          error.value = '请选择有效的图片文件 (JPG, PNG, WebP, GIF, BMP)'
        }
      }
    }

    const handleImageFile = (file) => {
      const reader = new FileReader()
      reader.onload = (e) => {
        selectedImage.value = file
        originalImage.value = e.target.result
        processedImage.value = null
        error.value = ''
        successMessage.value = ''
        processingTime.value = 0
        
        // 立即设置文件大小
        imageStats.original.size = formatFileSize(file.size)
        
        // 获取图片尺寸
        const img = new Image()
        img.onload = () => {
          imageStats.original.width = img.width
          imageStats.original.height = img.height
        }
        img.onerror = () => {
          error.value = '图片加载失败'
        }
        img.src = e.target.result
      }
      reader.onerror = () => {
        error.value = '文件读取失败'
      }
      reader.readAsDataURL(file)
    }

    const formatFileSize = (bytes) => {
      if (bytes === 0) return '0 Bytes'
      const k = 1024
      const sizes = ['Bytes', 'KB', 'MB', 'GB']
      const i = Math.floor(Math.log(bytes) / Math.log(k))
      return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
    }

    const getAdaptiveStrengthDescription = () => {
      const strength = params.adaptiveStrength
      if (strength < 0.8) return '保守调整 - 轻微自适应'
      if (strength < 1.2) return '标准调整 - 平衡自适应'
      if (strength < 1.6) return '激进调整 - 强烈自适应'
      return '极强调整 - 最大自适应'
    }

    const getSaturationDescription = () => {
      const saturation = params.enhancementOptions.saturationEnhancement
      if (saturation < 1.0) return '降低饱和度'
      if (saturation > 1.0) return '增强饱和度'
      return '保持原始饱和度'
    }

    const getContrastDescription = () => {
      const contrast = params.enhancementOptions.contrastEnhancement
      if (contrast < 1.0) return '降低对比度'
      if (contrast > 1.0) return '增强对比度'
      return '保持原始对比度'
    }

    const getBrightnessDescription = () => {
      const brightness = params.enhancementOptions.brightnessEnhancement
      if (brightness < 1.0) return '降低明度'
      if (brightness > 1.0) return '增强明度'
      return '保持原始明度'
    }

    const getColorBalanceDescription = (atmosphericLight) => {
      const { r, g, b } = atmosphericLight
      const maxChannel = Math.max(r, g, b)
      const minChannel = Math.min(r, g, b)
      const range = maxChannel - minChannel
      
      if (range < 0.1) return '平衡 - 各通道差异小'
      if (b > r && b > g) return '偏蓝 - 蓝色通道较强'
      if (r > g && r > b) return '偏红 - 红色通道较强'
      if (g > r && g > b) return '偏绿 - 绿色通道较强'
      return '混合 - 多通道平衡'
    }

    const processImage = async () => {
      if (!selectedImage.value) return

      isProcessing.value = true
      error.value = ''
      successMessage.value = ''
      const startTime = performance.now()

      try {
        // 图像加载阶段
        const imageLoadStart = performance.now()
        const img = new Image()
        img.crossOrigin = 'anonymous'
        
        await new Promise((resolve, reject) => {
          img.onload = resolve
          img.onerror = reject
          img.src = originalImage.value
        })
        const imageLoadTime = performance.now() - imageLoadStart
        console.log(`图像加载耗时: ${imageLoadTime.toFixed(2)}ms`)

        // Canvas准备阶段
        const canvasPrepStart = performance.now()
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        canvas.width = img.width
        canvas.height = img.height
        ctx.drawImage(img, 0, 0)
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const canvasPrepTime = performance.now() - canvasPrepStart
        console.log(`Canvas准备耗时: ${canvasPrepTime.toFixed(2)}ms`)
        
        // WebGPU处理阶段
        const webgpuStart = performance.now()
        const result = await dehazeImageWebGPUSimple(imageData, {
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
        const webgpuTime = performance.now() - webgpuStart
        console.log(`WebGPU处理耗时: ${webgpuTime.toFixed(2)}ms`)

        // 结果转换阶段
        const resultConvStart = performance.now()
        const outputCanvas = document.createElement('canvas')
        const outputCtx = outputCanvas.getContext('2d')
        outputCanvas.width = result.imageData.width
        outputCanvas.height = result.imageData.height
        outputCtx.putImageData(result.imageData, 0, 0)
        
        // 保存处理结果和自适应检测结果
        processingResult.value = result
        hazeDetectionResult.value = result.adaptiveInfo
        
        // 直接使用canvas对象，不转换为DataURL
        processedImage.value = outputCanvas
        const resultConvTime = performance.now() - resultConvStart
        console.log(`结果转换耗时: ${resultConvTime.toFixed(2)}ms`)
        
        // 在下一个tick中绘制canvas内容
        await nextTick()
        if (processedCanvas.value && outputCanvas) {
          const ctx = processedCanvas.value.getContext('2d')
          ctx.drawImage(outputCanvas, 0, 0)
        }
        
        processingTime.value = Math.round(performance.now() - startTime)
        
        successMessage.value = `图像处理完成！耗时 ${processingTime.value}ms`
        
        imageStats.processed.width = result.imageData.width
        imageStats.processed.height = result.imageData.height
        // 估算处理后的图像大小（基于像素数量）
        const estimatedSize = result.imageData.width * result.imageData.height * 4 // RGBA每像素4字节
        imageStats.processed.size = formatFileSize(estimatedSize)

        // 输出详细耗时分析
        console.log('=== 详细耗时分析 ===')
        console.log(`图像加载: ${imageLoadTime.toFixed(2)}ms`)
        console.log(`Canvas准备: ${canvasPrepTime.toFixed(2)}ms`)
        console.log(`WebGPU处理: ${webgpuTime.toFixed(2)}ms`)
        console.log(`结果转换: ${resultConvTime.toFixed(2)}ms`)
        console.log(`总耗时: ${processingTime.value}ms`)
        console.log(`WebGPU占比: ${((webgpuTime / processingTime.value) * 100).toFixed(1)}%`)

      } catch (err) {
        // @织: 错误信息 - 处理图像时出错: ${err}
        error.value = `处理图像时出错: ${err.message}`
      } finally {
        isProcessing.value = false
      }
    }

    const resetImage = () => {
      selectedImage.value = null
      originalImage.value = null
      processedImage.value = null
      error.value = ''
      successMessage.value = ''
      processingTime.value = 0
      hazeDetectionResult.value = null
      processingResult.value = null
      imageStats.original = { width: 0, height: 0, size: '0 KB' }
      imageStats.processed = { width: 0, height: 0, size: '0 KB' }
    }

    return {
      fileInput,
      selectedImage,
      originalImage,
      processedImage,
      processedCanvas,
      isProcessing,
      isDragOver,
      error,
      successMessage,
      processingTime,
      imageStats,
      params,
      statusMessage,
      isCanvasObject,
      triggerFileInput,
      handleFileSelect,
      handleDrop,
      processImage,
      resetImage,
      hazeDetectionResult,
      processingResult,
      getAdaptiveStrengthDescription,
      getSaturationDescription,
      getContrastDescription,
      getBrightnessDescription,
      getColorBalanceDescription
    }
  }
}
</script> 