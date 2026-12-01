// Mini App «Капуста»: вкладки «Здоровье», «Операции» и «Категории», карточка операции. Тема — themeParams Telegram (CSS-переменные
// --tg-theme-*), отступы — safeAreaInset. «Назад» — системная BackButton. Данные — только в памяти страницы.
// Здесь только запуск: приложение — js/shell.js (createApp), его зависимости — документ, окно и Telegram этой страницы.
import { createApp } from './shell.js';

// правка 7: на iOS :active у кнопок срабатывает, только если на странице есть слушатель touchstart
document.addEventListener('touchstart', () => {}, { passive: true });

createApp({ doc: document, win: window, search: location.search }).start();
