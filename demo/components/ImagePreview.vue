<template>
  <div class="image-preview">
    <!-- 拖拽上传区域 -->
    <div 
      v-if="!originalImage"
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
            :alt="imageName"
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

    <!-- 隐藏的文件输入框 -->
    <input 
      ref="fileInput" 
      type="file" 
      accept="image/jpeg,image/jpg,image/png,image/webp,image/gif,image/bmp" 
      @change="handleFileSelect"
      style="display: none"
    />
  </div>
</template>

<script setup>
import { ref, computed, nextTick, watch } from 'vue'

const props = defineProps({
  originalImage: {
    type: String,
    default: null
  },
  processedImage: {
    type: [String, Object],
    default: null
  },
  imageName: {
    type: String,
    default: ''
  },
  isDragOver: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits([
  'file-select',
  'drop',
  'drag-over',
  'drag-leave',
  'trigger-file-input'
])

const processedCanvas = ref(null)
const fileInput = ref(null)

const isCanvasObject = computed(() => {
  return props.processedImage && props.processedImage instanceof HTMLCanvasElement
})

// 事件处理函数
const handleFileSelect = (event) => {
  emit('file-select', event)
}

const handleDrop = (event) => {
  emit('drop', event)
}

const handleDragOver = (event) => {
  emit('drag-over', event)
}

const handleDragLeave = () => {
  emit('drag-leave')
}

const triggerFileInput = () => {
  emit('trigger-file-input')
}

// 监听processedImage变化，更新canvas内容
watch(() => props.processedImage, async (newImage) => {
  if (newImage && isCanvasObject.value) {
    await nextTick()
    if (processedCanvas.value && newImage) {
      const ctx = processedCanvas.value.getContext('2d')
      ctx.drawImage(newImage, 0, 0)
    }
  }
}, { immediate: true })

// 暴露方法给父组件
defineExpose({
  fileInput
})
</script>

<style scoped>
.image-preview {
  width: 100%;
  height: 100%;
}

.upload-area {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  border: 2px dashed var(--border-color);
  border-radius: 8px;
  background: var(--bg-secondary);
  transition: all 0.3s ease;
  cursor: pointer;
}

.upload-area:hover {
  border-color: var(--accent-color);
  background: var(--bg-hover);
}

.upload-area.dragover {
  border-color: var(--accent-color);
  background: var(--bg-hover);
  transform: scale(1.02);
}

.upload-content {
  text-align: center;
  color: var(--text-secondary);
}

.upload-icon {
  font-size: 3rem;
  margin-bottom: 1rem;
}

.upload-content h3 {
  margin: 0 0 0.5rem 0;
  color: var(--text-primary);
}

.upload-content p {
  margin: 0;
  font-size: 0.9rem;
}

.image-container {
  display: flex;
  gap: 1rem;
  height: 100%;
}

.image-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.panel-title {
  margin: 0 0 1rem 0;
  font-size: 1.1rem;
  font-weight: 600;
  color: var(--text-primary);
  text-align: center;
}

.image-wrapper {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-secondary);
  border-radius: 8px;
  overflow: hidden;
  position: relative;
}

.display-image {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: 4px;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .image-container {
    flex-direction: column;
  }
  
  .image-panel {
    min-height: 200px;
  }
}
</style> 