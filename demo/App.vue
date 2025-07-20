<template>
  <div class="app">
    <!-- 顶部工具栏 -->
    <header class="toolbar">
      <div class="toolbar-left">
        <h1 class="app-title">图像去雾工具</h1>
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
          <h3 class="panel-title">算法选择</h3>
          <div class="algorithm-selector">
            <label class="radio-item">
              <input 
                type="radio" 
                v-model="selectedAlgorithm" 
                value="dcp"
                :disabled="isProcessing"
              />
              <span class="radio-label">暗通道先验 (DCP)</span>
            </label>
            <label class="radio-item">
              <input 
                type="radio" 
                v-model="selectedAlgorithm" 
                value="enhanced"
                :disabled="isProcessing"
              />
              <span class="radio-label">增强版算法</span>
            </label>
            <label class="radio-item">
              <input 
                type="radio" 
                v-model="selectedAlgorithm" 
                value="webgpu"
                :disabled="isProcessing"
              />
              <span class="radio-label">WebGPU加速版</span>
            </label>
          </div>
        </div>

        <div class="panel">
          <h3 class="panel-title">基础参数</h3>
          <div class="control-item">
            <div class="control-header">
              <label>窗口大小</label>
              <span class="value">{{ params.patch }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.patch" 
              min="1" 
              max="25" 
              step="1"
              :disabled="isProcessing"
            />
            <div class="control-hint">影响去雾效果的精细程度</div>
          </div>

          <div class="control-item">
            <div class="control-header">
              <label>去雾强度</label>
              <span class="value">{{ params.omega }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.omega" 
              min="0.7" 
              max="0.99" 
              step="0.01"
              :disabled="isProcessing"
            />
            <div class="control-hint">控制去雾的强度</div>
          </div>

          <div class="control-item">
            <div class="control-header">
              <label>最小透射率</label>
              <span class="value">{{ params.t0 }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.t0" 
              min="0.05" 
              max="0.9" 
              step="0.01"
              :disabled="isProcessing"
            />
            <div class="control-hint">防止过度去雾</div>
          </div>
        </div>

        <div class="panel">
          <h3 class="panel-title">高级参数</h3>
          <div class="control-item">
            <div class="control-header">
              <label>滤波半径</label>
              <span class="value">{{ params.r }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.r" 
              min="20" 
              max="100" 
              step="5"
              :disabled="isProcessing"
            />
            <div class="control-hint">引导滤波的半径</div>
          </div>

          <div class="control-item">
            <div class="control-header">
              <label>正则化参数</label>
              <span class="value">{{ params.eps }}</span>
            </div>
            <input 
              type="range" 
              v-model.number="params.eps" 
              min="0.0001" 
              max="0.01" 
              step="0.0001"
              :disabled="isProcessing"
            />
            <div class="control-hint">数值稳定性参数</div>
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
          <input 
            ref="fileInput" 
            type="file" 
            accept="image/*" 
            class="file-input" 
            @change="handleFileSelect"
          />
        </div>

        <!-- 图像对比视图 -->
        <div v-else class="image-comparison">
          <div class="comparison-container">
            <div class="image-panel">
              <div class="panel-header">
                <h3>原始图像</h3>
              </div>
              <div class="image-container">
                <img :src="originalImage" alt="原始图像" />
              </div>
            </div>

            <div class="image-panel">
              <div class="panel-header">
                <h3>处理后图像</h3>
                <div v-if="isProcessing" class="processing-indicator">
                  <div class="spinner"></div>
                  处理中...
                </div>
              </div>
              <div class="image-container">
                <img v-if="processedImage" :src="processedImage" alt="处理后图像" />
                <div v-else class="placeholder">
                  <span>点击"应用去雾"开始处理</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>

    <!-- 底部状态栏 -->
    <footer class="status-bar">
      <div class="status-left">
        <span v-if="selectedImage">已加载: {{ selectedImage.name }}</span>
      </div>
      <div class="status-center">
        <span v-if="selectedAlgorithm === 'dcp'">算法: 暗通道先验</span>
        <span v-else-if="selectedAlgorithm === 'webgpu'">算法: WebGPU加速版</span>
        <span v-else>算法: 增强版</span>
      </div>
      <div class="status-right">
        <span v-if="processingTime">处理时间: {{ processingTime }}ms</span>
      </div>
    </footer>

    <!-- 错误提示 -->
    <div v-if="error" class="error-toast">
      <span class="error-icon">⚠️</span>
      {{ error }}
      <button class="close-btn" @click="error = ''">×</button>
    </div>

    <!-- 成功提示 -->
    <div v-if="successMessage" class="success-toast">
      <span class="success-icon">✅</span>
      {{ successMessage }}
      <button class="close-btn" @click="successMessage = ''">×</button>
    </div>
  </div>
</template>

<script>
import { ref, reactive, computed } from 'vue'
import { dehaze } from '../src/1.js'
import { dehazeImage } from '../src/dehazing.js'
import { dehazeImageWebGPUSimple } from '../src/dehazing-webgpu-simple.js'

export default {
  name: 'App',
  setup() {
    const fileInput = ref(null)
    const selectedImage = ref(null)
    const originalImage = ref(null)
    const processedImage = ref(null)
    const isProcessing = ref(false)
    const isDragOver = ref(false)
    const error = ref('')
    const successMessage = ref('')
    const processingTime = ref(0)
    const selectedAlgorithm = ref('dcp')

    const imageStats = reactive({
      original: { width: 0, height: 0, size: '0 KB' },
      processed: { width: 0, height: 0, size: '0 KB' }
    })

    const params = reactive({
      patch: 15,
      omega: 0.95,
      t0: 0.1,
      r: 60,
      eps: 0.0001,
      quality: 'balanced',
      parallel: false
    })

    const statusMessage = computed(() => {
      if (isProcessing.value) return '正在处理图像...'
      if (!selectedImage.value) return '请选择图像文件'
      return '就绪'
    })

    const triggerFileInput = () => {
      fileInput.value.click()
    }

    const handleFileSelect = (event) => {
      const file = event.target.files[0]
      if (file) {
        handleImageFile(file)
      }
    }

    const handleDrop = (event) => {
      event.preventDefault()
      isDragOver.value = false
      
      const files = event.dataTransfer.files
      if (files.length > 0) {
        const file = files[0]
        if (file.type.startsWith('image/')) {
          handleImageFile(file)
        } else {
          error.value = '请选择图片文件'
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
        
        // 获取图片尺寸
        const img = new Image()
        img.onload = () => {
          imageStats.original.width = img.width
          imageStats.original.height = img.height
          imageStats.original.size = formatFileSize(file.size)
        }
        img.src = e.target.result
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

    const processImage = async () => {
      if (!selectedImage.value) return

      isProcessing.value = true
      error.value = ''
      successMessage.value = ''
      const startTime = performance.now()

      try {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        
        await new Promise((resolve, reject) => {
          img.onload = resolve
          img.onerror = reject
          img.src = originalImage.value
        })

        let result
        if (selectedAlgorithm.value === 'dcp') {
          result = dehaze(img, {
            patch: params.patch,
            omega: params.omega,
            t0: params.t0,
            r: params.r,
            eps: params.eps
          })
        } else if (selectedAlgorithm.value === 'webgpu') {
          const canvas = document.createElement('canvas')
          const ctx = canvas.getContext('2d')
          canvas.width = img.width
          canvas.height = img.height
          ctx.drawImage(img, 0, 0)
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
          
          result = await dehazeImageWebGPUSimple(imageData, {
            windowSize: params.patch,
            omega: params.omega,
            t0: params.t0
          })
        } else {
          const canvas = document.createElement('canvas')
          const ctx = canvas.getContext('2d')
          canvas.width = img.width
          canvas.height = img.height
          ctx.drawImage(img, 0, 0)
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
          
          result = dehazeImage(imageData, {
            windowSize: params.patch,
            omega: params.omega,
            t0: params.t0,
            radius: params.r,
            epsilon: params.eps
          })
        }

        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        canvas.width = result.width
        canvas.height = result.height
        ctx.putImageData(result, 0, 0)
        
        processedImage.value = canvas.toDataURL('image/png')
        processingTime.value = Math.round(performance.now() - startTime)
        
        successMessage.value = `图像处理完成！耗时 ${processingTime.value}ms`
        
        imageStats.processed.width = result.width
        imageStats.processed.height = result.height
        imageStats.processed.size = formatFileSize(
          Math.round(canvas.toDataURL('image/png').length * 0.75)
        )

      } catch (err) {
        console.error('处理图像时出错:', err)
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
      imageStats.original = { width: 0, height: 0, size: '0 KB' }
      imageStats.processed = { width: 0, height: 0, size: '0 KB' }
    }

    return {
      fileInput,
      selectedImage,
      originalImage,
      processedImage,
      isProcessing,
      isDragOver,
      error,
      successMessage,
      processingTime,
      selectedAlgorithm,
      imageStats,
      params,
      statusMessage,
      triggerFileInput,
      handleFileSelect,
      handleDrop,
      processImage,
      resetImage
    }
  }
}
</script> 