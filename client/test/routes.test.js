import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { createServer } from 'vite';

// Vite обрабатывает JSX для тестов. Отдельная библиотека тестирования не нужна.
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

function render(path) {
  return renderToString(React.createElement(MemoryRouter, { initialEntries: [path] }, React.createElement(App)));
}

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

test('защищённая страница не выдаёт профиль гостю', () => {
  assert.doesNotMatch(render('/profile'), /Личный кабинет/);
});

test('PrivateRoute отображает вложенный профиль авторизованного пользователя', () => {
  const user = { id: 1, email: 'routing-test@example.com', role: 'user', createdAt: '2026-01-01' };
  const html = renderToString(React.createElement(MemoryRouter, { initialEntries: ['/profile'] },
    React.createElement(Routes, null,
      React.createElement(Route, { element: React.createElement(PrivateRoute, { user }) },
        React.createElement(Route, { path: '/profile', element: React.createElement(ProfilePage, { user }) })))));
  assert.match(html, /Личный кабинет/);
  assert.match(html, /routing-test@example.com/);
});

test('PrivateRoute ждёт восстановления входа и сообщает об ошибке сети', () => {
  const checking = renderToString(React.createElement(MemoryRouter, null,
    React.createElement(PrivateRoute, { checking: true })));
  assert.match(checking, /Проверка входа/);
  const error = renderToString(React.createElement(MemoryRouter, null,
    React.createElement(PrivateRoute, { error: 'Сервер недоступен' })));
  assert.match(error, /Сервер недоступен/);
  assert.match(error, /Повторить/);
});
