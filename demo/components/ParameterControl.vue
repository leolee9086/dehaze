<template>
  <div class="control-item">
    <div class="control-header">
      <label>{{ label }}</label>
      <span class="value">{{ displayValue }}</span>
    </div>
    <input 
      type="range" 
      :value="modelValue"
      @input="handleInput"
      :min="min" 
      :max="max" 
      :step="step"
      :disabled="disabled"
    />
    <div class="control-hint">{{ hint }}</div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  label: {
    type: String,
    required: true
  },
  modelValue: {
    type: Number,
    required: true
  },
  min: {
    type: Number,
    default: 0
  },
  max: {
    type: Number,
    default: 1
  },
  step: {
    type: Number,
    default: 0.01
  },
  disabled: {
    type: Boolean,
    default: false
  },
  hint: {
    type: String,
    default: ''
  },
  formatValue: {
    type: Function,
    default: (value) => value
  }
})

const emit = defineEmits(['update:modelValue'])

const displayValue = computed(() => {
  return props.formatValue(props.modelValue)
})

const handleInput = (event) => {
  emit('update:modelValue', Number(event.target.value))
}
</script>

<style scoped>
.control-item {
  margin-bottom: 1rem;
}

.control-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.control-header label {
  font-weight: 500;
  color: var(--text-primary);
}

.value {
  font-weight: 600;
  color: var(--accent-color);
  font-size: 0.9rem;
}

input[type="range"] {
  width: 100%;
  height: 6px;
  border-radius: 3px;
  background: var(--slider-bg);
  outline: none;
  -webkit-appearance: none;
  margin-bottom: 0.5rem;
}

input[type="range"]::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--accent-color);
  cursor: pointer;
  transition: transform 0.2s ease;
}

input[type="range"]::-webkit-slider-thumb:hover {
  transform: scale(1.1);
}

input[type="range"]::-moz-range-thumb {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--accent-color);
  cursor: pointer;
  border: none;
  transition: transform 0.2s ease;
}

input[type="range"]::-moz-range-thumb:hover {
  transform: scale(1.1);
}

input[type="range"]:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.control-hint {
  font-size: 0.8rem;
  color: var(--text-secondary);
  line-height: 1.4;
}
</style> 