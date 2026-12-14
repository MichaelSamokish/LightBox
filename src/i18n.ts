import { ref } from 'vue'
import type { FlagCode } from './flags'

export type Locale = 'en' | 'ru'

export interface LocaleOption {
  id: Locale
  /** Native language name; intentionally not translated. */
  label: string
  flag: FlagCode
}

// Adding a language: register its flag in `src/flags.ts`, append an entry here,
// then add a matching messages object below (its type is enforced by `Locale`).
export const locales: LocaleOption[] = [
  { id: 'en', label: 'English', flag: 'gb' },
  { id: 'ru', label: 'Русский', flag: 'ru' },
]

const en = {
  undo: 'Undo',
  redo: 'Redo',
  history: 'Action history',
  historyInitial: 'Initial state',
  actionAddSource: 'Add point source',
  actionAddPlaneSource: 'Add plane source',
  actionAddBarrier: 'Add barrier',
  actionAddLens: 'Add lens',
  actionAddConcaveLens: 'Add concave lens',
  actionInsertPolygonPoint: 'Add polygon point',
  actionRemovePolygonPoint: 'Delete polygon point',
  actionAddCircle: 'Add circle',
  actionAddTriangle: 'Add triangle',
  actionAddPolygon: 'Add polygon',
  actionAddTube: 'Add tube',
  actionAddSlit: 'Add slit',
  actionAddPointSensor: 'Add point sensor',
  actionAddLineSensor: 'Add line sensor',
  actionDeleteShape: 'Delete shape',
  actionDeleteSource: 'Delete source',
  actionDeleteSensor: 'Delete sensor',
  actionMoveShape: 'Move shape',
  actionMoveSource: 'Move source',
  actionMoveSensor: 'Move sensor',
  actionEditShape: 'Edit shape',
  actionEditSource: 'Edit source',
  actionEditSensor: 'Edit sensor',
  actionInsertTubePoint: 'Add tube point',
  actionEditMaterial: 'Edit material',
  actionAddMaterial: 'Add material',
  actionChangeMaterial: 'Change material',
  play: 'Play',
  pause: 'Pause',
  reset: 'Reset',
  settings: 'Settings',
  fullscreen: 'Fullscreen',
  exitFullscreen: 'Exit fullscreen',
  newProject: 'New project',
  save: 'Save',
  load: 'Load',
  cancel: 'Cancel',
  discard: "Don't save",
  unsavedTitle: 'Unsaved changes',
  unsavedMessage:
    'The current project has unsaved changes. Save them before continuing?',
  loadErrorTitle: 'Could not load project',
  loadError: 'The selected file is not a valid LightBox project JSON file.',
  language: 'Language',
  switchToLight: 'Switch to light theme',
  switchToDark: 'Switch to dark theme',

  panelTools: 'Tools',
  panelProperties: 'Properties',
  panelSensors: 'Sensors',

  toolSelect: 'Select',
  toolPan: 'Pan',
  toolSource: 'Point',
  toolPlaneSource: 'Plane',
  toolSlit: 'Slit',
  toolBarrier: 'Barrier',
  toolLens: 'Lens',
  toolConcaveLens: 'Concave lens',
  toolCircle: 'Circle',
  toolTriangle: 'Triangle',
  toolPolygon: 'Polygon',
  toolTube: 'Tube',
  toolSensorPoint: 'Point sensor',
  toolSensorLine: 'Line sensor',
  toolMeasure: 'Measure',
  toolErase: 'Erase',

  toolGroupNavigation: 'Navigation',
  toolGroupSources: 'Sources',
  toolGroupSensors: 'Sensors',
  toolGroupOptics: 'Obstacles & optics',
  toolGroupShapes: 'Shapes',
  toolGroupUtilities: 'Utilities',

  sectionSource: 'Source',
  sectionSensor: 'Sensor',
  sectionSimulation: 'Simulation',
  sectionView: 'View',
  sectionGeometry: 'Geometry',
  sectionMaterial: 'Material',

  wavelength: 'Wavelength',
  amplitude: 'Amplitude',
  phase: 'Phase',
  speed: 'Speed',
  damping: 'Damping',
  scatterScale: 'Scatter scale',
  colorMap: 'Color map',
  viewMode: 'Mode',
  modeAmplitude: 'Amplitude',
  modeIntensity: 'Intensity',
  amplitudeGain: 'Amplitude gain',
  intensityGain: 'Intensity gain',
  resolution: 'Resolution',
  res720p: '720p',
  res1080p: '1080p',
  res1440p: '1440p',
  res4k: '4K',

  colorOcean: 'Ocean',
  colorViolet: 'Violet',
  colorThermal: 'Thermal',

  simulationSettings: 'Simulation & view',
  close: 'Close',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  resetView: 'Reset view',
  viewNavigationHint: 'Wheel zooms. Drag with the middle mouse button or Space to pan.',

  noSelection: 'Nothing selected',
  noSelectionHint: 'Click a shape, source or sensor on the canvas to edit its properties.',
  positionX: 'X position',
  positionY: 'Y position',
  radiusX: 'Radius X',
  radiusY: 'Radius Y',
  shapeWidth: 'Width',
  shapeHeight: 'Height',
  shapeThickness: 'Center thickness',
  shapeCurvature: 'Concavity / convexity',
  curvatureHint:
    'Positive values bend the sides inward (concave); negative values bend them outward (convex).',
  roundedCaps: 'Rounded caps',
  vertexCount: '{count} vertices',
  addTubePoint: 'Add point',
  addPolygonPoint: 'Add point',
  deletePolygonPoint: 'Delete point',
  tubeHint:
    'Double-click the curve to add a point. Dragging a handle bends the curve symmetrically.',
  polygonHint:
    'Double-click an edge or click its + handle to add a point. Double-click or right-click a vertex to delete it.',
  material: 'Material',
  newMaterial: 'New material',
  materialUsedBy: 'Shared by {count} shapes',
  refractiveIndex: 'Refractive index',
  absorption: 'Absorption',
  scattering: 'Scattering',
  wall: 'Reflecting wall',
  color: 'Color',
  sourceType: 'Type',
  pointSource: 'Point',
  planeSource: 'Plane',
  directionX: 'Direction X',
  directionY: 'Direction Y',
  sigma: 'Width σ',
  deleteSelection: 'Delete',
  sensorKindPoint: 'Point sensor',
  sensorKindLine: 'Line sensor',
  sensorStartX: 'Start X',
  sensorStartY: 'Start Y',
  sensorEndX: 'End X',
  sensorEndY: 'End Y',
  sensorLength: 'Length',
  sensorEnabled: 'Enabled',
  sensorPointHint: 'Samples amplitude and intensity at a single point on the canvas.',
  sensorLineHint: 'Samples 128 points along the strip and shows the intensity profile.',

  waveSimulation: 'Wave simulation',
  initializing: 'Starting simulation engine…',
  webgpuUnsupported: 'WebGPU is not available in this browser.',
  webgpuInitFailed: 'The simulation engine could not start.',

  statFps: 'fps',
  statFrame: 'frame',
  statSim: 'sim',
  statSteps: 'steps',
  statSpeed: 'speed',
  statBake: 'bake',

  sensor: 'Sensor {name}',
  toggleSensor: 'Toggle sensor {name}',
  noSensors: 'No sensors enabled',
}

export type MessageKey = keyof typeof en

const ru: Record<MessageKey, string> = {
  undo: 'Отменить',
  redo: 'Повторить',
  history: 'История действий',
  historyInitial: 'Начальное состояние',
  actionAddSource: 'Добавить точечный источник',
  actionAddPlaneSource: 'Добавить плоский источник',
  actionAddBarrier: 'Добавить барьер',
  actionAddLens: 'Добавить линзу',
  actionAddConcaveLens: 'Добавить вогнутую линзу',
  actionInsertPolygonPoint: 'Добавить точку полигона',
  actionRemovePolygonPoint: 'Удалить точку полигона',
  actionAddCircle: 'Добавить круг',
  actionAddTriangle: 'Добавить треугольник',
  actionAddPolygon: 'Добавить полигон',
  actionAddTube: 'Добавить трубку',
  actionAddSlit: 'Добавить щель',
  actionAddPointSensor: 'Добавить точечный датчик',
  actionAddLineSensor: 'Добавить датчик-полоску',
  actionDeleteShape: 'Удалить фигуру',
  actionDeleteSource: 'Удалить источник',
  actionDeleteSensor: 'Удалить датчик',
  actionMoveShape: 'Переместить фигуру',
  actionMoveSource: 'Переместить источник',
  actionMoveSensor: 'Переместить датчик',
  actionEditShape: 'Изменить фигуру',
  actionEditSource: 'Изменить источник',
  actionEditSensor: 'Изменить датчик',
  actionInsertTubePoint: 'Добавить точку трубки',
  actionEditMaterial: 'Изменить материал',
  actionAddMaterial: 'Добавить материал',
  actionChangeMaterial: 'Сменить материал',
  play: 'Запустить',
  pause: 'Пауза',
  reset: 'Сбросить',
  settings: 'Настройки',
  fullscreen: 'Полный экран',
  exitFullscreen: 'Выйти из полноэкранного режима',
  newProject: 'Новый проект',
  save: 'Сохранить',
  load: 'Загрузить',
  cancel: 'Отмена',
  discard: 'Не сохранять',
  unsavedTitle: 'Несохранённые изменения',
  unsavedMessage:
    'В текущем проекте есть несохранённые изменения. Сохранить их перед продолжением?',
  loadErrorTitle: 'Не удалось загрузить проект',
  loadError: 'Выбранный файл не является корректным JSON-файлом проекта LightBox.',
  language: 'Язык',
  switchToLight: 'Включить светлую тему',
  switchToDark: 'Включить тёмную тему',

  panelTools: 'Инструменты',
  panelProperties: 'Свойства',
  panelSensors: 'Датчики',

  toolSelect: 'Выбор',
  toolPan: 'Панорама',
  toolSource: 'Точка',
  toolPlaneSource: 'Плоскость',
  toolSlit: 'Щель',
  toolBarrier: 'Барьер',
  toolLens: 'Линза',
  toolConcaveLens: 'Вогнутая линза',
  toolCircle: 'Круг',
  toolTriangle: 'Треугольник',
  toolPolygon: 'Полигон',
  toolTube: 'Трубка',
  toolSensorPoint: 'Точечный датчик',
  toolSensorLine: 'Датчик-полоска',
  toolMeasure: 'Измерение',
  toolErase: 'Ластик',

  toolGroupNavigation: 'Навигация',
  toolGroupSources: 'Источники',
  toolGroupSensors: 'Датчики',
  toolGroupOptics: 'Препятствия и оптика',
  toolGroupShapes: 'Фигуры',
  toolGroupUtilities: 'Сервис',

  sectionSource: 'Источник',
  sectionSensor: 'Датчик',
  sectionSimulation: 'Симуляция',
  sectionView: 'Вид',
  sectionGeometry: 'Геометрия',
  sectionMaterial: 'Материал',

  wavelength: 'Длина волны',
  amplitude: 'Амплитуда',
  phase: 'Фаза',
  speed: 'Скорость',
  damping: 'Затухание',
  scatterScale: 'Масштаб рассеяния',
  colorMap: 'Цветовая карта',
  viewMode: 'Режим',
  modeAmplitude: 'Амплитуда',
  modeIntensity: 'Интенсивность',
  amplitudeGain: 'Усиление амплитуды',
  intensityGain: 'Усиление интенсивности',
  resolution: 'Разрешение',
  res720p: '720p',
  res1080p: '1080p',
  res1440p: '1440p',
  res4k: '4K',

  colorOcean: 'Океан',
  colorViolet: 'Фиолетовый',
  colorThermal: 'Тепловая',

  simulationSettings: 'Симуляция и вид',
  close: 'Закрыть',
  zoomIn: 'Приблизить',
  zoomOut: 'Отдалить',
  resetView: 'Сбросить масштаб',
  viewNavigationHint: 'Колесо — масштаб. Перетаскивание средней кнопкой мыши или Space — панорама.',

  noSelection: 'Ничего не выбрано',
  noSelectionHint: 'Нажмите на фигуру, источник или датчик на канвасе, чтобы изменить его свойства.',
  positionX: 'Позиция X',
  positionY: 'Позиция Y',
  radiusX: 'Радиус X',
  radiusY: 'Радиус Y',
  shapeWidth: 'Ширина',
  shapeHeight: 'Высота',
  shapeThickness: 'Толщина в центре',
  shapeCurvature: 'Вогнутость / выпуклость',
  curvatureHint:
    'Положительные значения изгибают стороны внутрь (вогнутая линза), отрицательные — наружу (выпуклая).',
  roundedCaps: 'Скруглённые наконечники',
  vertexCount: 'Вершин: {count}',
  addTubePoint: 'Добавить точку',
  addPolygonPoint: 'Добавить точку',
  deletePolygonPoint: 'Удалить точку',
  tubeHint:
    'Двойной клик по кривой добавляет точку. Ручки изгибают кривую симметрично.',
  polygonHint:
    'Двойной клик по стороне или нажатие на ручку + добавляет точку. Двойной клик или правый клик по вершине удаляет её.',
  material: 'Материал',
  newMaterial: 'Новый материал',
  materialUsedBy: 'Используется в фигурах: {count}',
  refractiveIndex: 'Показатель преломления',
  absorption: 'Поглощение',
  scattering: 'Рассеяние',
  wall: 'Отражающая стенка',
  color: 'Цвет',
  sourceType: 'Тип',
  pointSource: 'Точка',
  planeSource: 'Плоскость',
  directionX: 'Направление X',
  directionY: 'Направление Y',
  sigma: 'Ширина σ',
  deleteSelection: 'Удалить',
  sensorKindPoint: 'Точечный датчик',
  sensorKindLine: 'Датчик-полоска',
  sensorStartX: 'Начало X',
  sensorStartY: 'Начало Y',
  sensorEndX: 'Конец X',
  sensorEndY: 'Конец Y',
  sensorLength: 'Длина',
  sensorEnabled: 'Включён',
  sensorPointHint: 'Измеряет амплитуду и интенсивность в одной точке поля.',
  sensorLineHint: 'Снимает 128 отсчётов вдоль полоски и показывает профиль интенсивности.',

  waveSimulation: 'Визуализация волн',
  initializing: 'Запуск движка симуляции…',
  webgpuUnsupported: 'WebGPU недоступен в этом браузере.',
  webgpuInitFailed: 'Не удалось запустить движок симуляции.',

  statFps: 'fps',
  statFrame: 'кадр',
  statSim: 'сим',
  statSteps: 'шаги',
  statSpeed: 'скор.',
  statBake: 'запекание',

  sensor: 'Датчик {name}',
  toggleSensor: 'Переключить датчик {name}',
  noSensors: 'Нет включённых датчиков',
}

const messages: Record<Locale, Record<MessageKey, string>> = { en, ru }

const LOCALE_KEY = 'lightbox.locale'

function isLocale(value: string): value is Locale {
  return locales.some((item) => item.id === value)
}

function getStoredLocale(): Locale | null {
  try {
    const value = localStorage.getItem(LOCALE_KEY)
    return value && isLocale(value) ? value : null
  } catch {
    return null
  }
}

function detectLocale(): Locale {
  const stored = getStoredLocale()
  if (stored) {
    return stored
  }
  const preferred =
    typeof navigator !== 'undefined' ? navigator.language.toLowerCase() : ''
  const match = locales.find((item) => preferred.startsWith(item.id))
  return match?.id ?? 'en'
}

const locale = ref<Locale>(detectLocale())

if (typeof document !== 'undefined') {
  document.documentElement.lang = locale.value
}

function setLocale(next: Locale) {
  locale.value = next
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next
  }
  try {
    localStorage.setItem(LOCALE_KEY, next)
  } catch {
    // Storage can be unavailable in private mode; keep the in-memory locale.
  }
}

export function useI18n() {
  function t(key: MessageKey, params?: Record<string, string | number>): string {
    let message = messages[locale.value][key] ?? messages.en[key] ?? key
    if (params) {
      for (const [name, value] of Object.entries(params)) {
        message = message.split(`{${name}}`).join(String(value))
      }
    }
    return message
  }

  return { locale, t, setLocale }
}
