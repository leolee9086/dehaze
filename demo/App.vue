<template>
  <div class="container">
    <div class="header">
      <h1>图像去雾算法演示</h1>
      <p>基于暗通道先验的高性能图像去雾算法</p>
    </div>

    <!-- 文件上传区域 -->
    <div 
      class="upload-section" 
      :class="{ dragover: isDragOver }"
      @drop="handleDrop"
      @dragover.prevent="isDragOver = true"
      @dragleave="isDragOver = false"
      @click="triggerFileInput"
    >
      <input 
        ref="fileInput" 
        type="file" 
        accept="image/*" 
        class="file-input" 
        @change="handleFileSelect"
      />
      <button class="upload-btn">
        {{ selectedImage ? '重新选择图片' : '点击或拖拽上传图片' }}
      </button>
      <p v-if="selectedImage" style="margin-top: 10px; color: #27ae60;">
        已选择: {{ selectedImage.name }}
      </p>
    </div>

    <!-- 算法选择 -->
    <div class="algorithm-tabs">
      <button 
        class="tab-btn" 
        :class="{ active: selectedAlgorithm === 'dcp' }"
        @click="selectedAlgorithm = 'dcp'"
      >
        暗通道先验算法 (DCP)
      </button>
      <button 
        class="tab-btn" 
        :class="{ active: selectedAlgorithm === 'enhanced' }"
        @click="selectedAlgorithm = 'enhanced'"
      >
        增强版算法
      </button>
    </div>

    <!-- 参数控制 -->
    <div class="controls">
      <div class="control-group">
        <h3>基础参数</h3>
        <div class="control-item">
          <label>窗口大小 (Patch Size)</label>
          <input 
            type="range" 
            v-model.number="params.patch" 
            min="5" 
            max="25" 
            step="2"
          />
          <div class="value-display">当前值: {{ params.patch }}</div>
        </div>
        <div class="control-item">
          <label>去雾强度 (Omega)</label>
          <input 
            type="range" 
            v-model.number="params.omega" 
            min="0.7" 
            max="0.99" 
            step="0.01"
          />
          <div class="value-display">当前值: {{ params.omega }}</div>
        </div>
        <div class="control-item">
          <label>最小透射率 (T0)</label>
          <input 
            type="range" 
            v-model.number="params.t0" 
            min="0.05" 
            max="1" 
            step="0.01"
          />
          <div class="value-display">当前值: {{ params.t0 }}</div>
        </div>
      </div>

      <div class="control-group">
        <h3>滤波参数</h3>
        <div class="control-item">
          <label>引导滤波半径 (Radius)</label>
          <input 
            type="range" 
            v-model.number="params.r" 
            min="20" 
            max="100" 
            step="5"
          />
          <div class="value-display">当前值: {{ params.r }}</div>
        </div>
        <div class="control-item">
          <label>正则化参数 (Epsilon)</label>
          <input 
            type="range" 
            v-model.number="params.eps" 
            min="0.0001" 
            max="0.01" 
            step="0.0001"
          />
          <div class="value-display">当前值: {{ params.eps }}</div>
        </div>
      </div>

      <div class="control-group">
        <h3>性能参数</h3>
        <div class="control-item">
          <label>处理质量</label>
          <select v-model="params.quality">
            <option value="fast">快速 (低质量)</option>
            <option value="balanced">平衡</option>
            <option value="high">高质量</option>
          </select>
        </div>
        <div class="control-item">
          <label>并行处理</label>
          <input type="checkbox" v-model="params.parallel" />
          <span style="margin-left: 8px;">启用多线程</span>
        </div>
      </div>
    </div>

    <!-- 处理按钮 -->
    <button 
      class="process-btn" 
      @click="processImage" 
      :disabled="!selectedImage || isProcessing"
    >
      {{ isProcessing ? '处理中...' : '开始处理' }}
    </button>

    <!-- 错误提示 -->
    <div v-if="error" class="error">
      {{ error }}
    </div>

    <!-- 成功提示 -->
    <div v-if="successMessage" class="success">
      {{ successMessage }}
    </div>

    <!-- 结果显示 -->
    <div v-if="originalImage || processedImage" class="results">
      <div class="result-card">
        <h3>原始图像</h3>
        <div class="image-container">
          <img :src="originalImage" alt="原始图像" />
        </div>
        <div class="stats">
          <div>尺寸: {{ imageStats.original.width }} × {{ imageStats.original.height }}</div>
          <div>文件大小: {{ imageStats.original.size }}</div>
        </div>
      </div>

      <div class="result-card">
        <h3>处理后图像</h3>
        <div class="image-container">
          <img :src="processedImage" alt="处理后图像" />
          <div v-if="isProcessing" class="loading">处理中...</div>
        </div>
        <div class="stats">
          <div>处理时间: {{ processingTime }}ms</div>
          <div>算法: {{ selectedAlgorithm === 'dcp' ? '暗通道先验' : '增强版' }}</div>
          <div>参数: patch={{ params.patch }}, ω={{ params.omega }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { ref, reactive, computed } from 'vue'
import { dehaze } from '../src/1.js'
import { dehazeImage } from '../src/dehazing.js'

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
          // 使用1.js中的算法
          result = dehaze(img, {
            patch: params.patch,
            omega: params.omega,
            t0: params.t0,
            r: params.r,
            eps: params.eps
          })
        } else {
          // 使用dehazing.js中的算法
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

        // 将结果转换为base64
        const canvas = document.createElement('canvas')
        const ctx = canvas.getContext('2d')
        canvas.width = result.width
        canvas.height = result.height
        ctx.putImageData(result, 0, 0)
        
        processedImage.value = canvas.toDataURL('image/png')
        processingTime.value = Math.round(performance.now() - startTime)
        
        successMessage.value = `图像处理完成！耗时 ${processingTime.value}ms`
        
        // 更新处理后图片的统计信息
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
      triggerFileInput,
      handleFileSelect,
      handleDrop,
      processImage
    }
  }
}
</script> 