import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { createServer } from 'vite';

const vite = await createServer({
  root: fileURLToPath(new URL('../', import.meta.url)),
  server: { middlewareMode: true, hmr: false },
  appType: 'custom'
});
after(() => vite.close());
globalThis.sessionStorage = { getItem: () => null };
const { default: App } = await vite.ssrLoadModule('/src/App.jsx');
const { default: PrivateRoute } = await vite.ssrLoadModule('/src/components/PrivateRoute.jsx');
const { default: ProfilePage } = await vite.ssrLoadModule('/src/pages/ProfilePage.jsx');
const { AuthContext } = await vite.ssrLoadModule('/src/context/AuthContext.jsx');
const { PreferencesProvider } = await vite.ssrLoadModule('/src/context/PreferencesContext.jsx');
const { FavoritesProvider } = await vite.ssrLoadModule('/src/context/FavoritesContext.jsx');

function renderElement(element, path = '/', auth = {}, preferences) {
  const account = { user: null, checking: false, authError: '', ...auth };
  return renderToString(React.createElement(MemoryRouter, { initialEntries: [path] },
    React.createElement(PreferencesProvider, { storage: preferences && { initial: preferences } },
      React.createElement(AuthContext.Provider, { value: account },
        React.createElement(FavoritesProvider, null, element)))));
}
const render = path => renderElement(React.createElement(App), path);

test('главная и описание проекта доступны без входа', () => {
  assert.match(render('/'), /Место для ваших мыслей/);
  assert.match(render('/about'), /<h1>О проекте<\/h1>/);
});

test('активная ссылка соответствует разделу, включая страницу поста', () => {
  assert.match(render('/'), /aria-current="page" class="nav-link active" href="\/"/);
  assert.match(render('/tweets/5'), /aria-current="page" class="nav-link active" href="\/tweets"/);
  assert.doesNotMatch(render('/about'), /class="nav-link active" href="\/"/);
});

test('неизвестный адрес попадает на 404', () => {
  assert.match(render('/unknown/deep/path'), /Страница не найдена/);
});

test('страница входа содержит настоящую форму', () => {
  const html = render('/login');
  assert.match(html, /С возвращением/);
  assert.match(html, /type="password"/);
});

test('защищённые страницы не выдают данные гостю', () => {
  assert.doesNotMatch(render('/profile'), /Личный кабинет/);
  assert.doesNotMatch(render('/favorites'), /Здесь пока нет публикаций/);
});

const user = { id: 1, email: 'routing-test@example.com', role: 'user', createdAt: '2026-01-01' };

test('PrivateRoute отображает вложенный профиль через AuthContext', () => {
  const html = renderElement(React.createElement(Routes, null,
    React.createElement(Route, { element: React.createElement(PrivateRoute) },
      React.createElement(Route, { path: '/profile', element: React.createElement(ProfilePage) }))), '/profile', { user });
  assert.match(html, /Личный кабинет/);
  assert.match(html, /routing-test@example.com/);
});

test('PrivateRoute ждёт восстановления входа и сообщает об ошибке сети', () => {
  assert.match(renderElement(React.createElement(PrivateRoute), '/', { checking: true }), /Проверка входа/);
  const html = renderElement(React.createElement(PrivateRoute), '/', { authError: 'Сервер недоступен' });
  assert.match(html, /Сервер недоступен/);
  assert.match(html, /Повторить/);
});

test('избранное доступно после входа и имеет активный пункт меню', () => {
  const html = renderElement(React.createElement(App), '/favorites', { user });
  assert.match(html, /Здесь пока нет публикаций/);
  assert.match(html, /aria-current="page" class="nav-link active" href="\/favorites"/);
});

test('сохранённый язык применяется после загрузки настроек аккаунта', () => {
  const preferences = { language: 'en', theme: 'dark' };
  const page = React.createElement(App);
  assert.match(render('/login'), /С возвращением/);
  assert.doesNotMatch(render('/'), /class="theme-toggle"/);
  assert.match(renderElement(page, '/', { user }, preferences), /A place for your thoughts/);
  assert.match(renderElement(page, '/profile', { user }, preferences), /Change password/);
  assert.match(renderElement(page, '/unknown', { user }, preferences), /Page not found/);
});
