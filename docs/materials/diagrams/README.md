# Диаграммы курсового проекта (HTML)

Открывать файлы в браузере (двойной клик или Live Preview). Стили общие: [`_assets/diagram.css`](_assets/diagram.css).

По образцу отчёта (раздел 2.1–2.2) и чек-листа методички подготовлены:

| № | Файл | Содержание | Нотация |
|---|------|------------|---------|
| 1 | [`01_deployment.html`](01_deployment.html) | Развёртывание | UML Deployment |
| 2 | [`02_use_case.html`](02_use_case.html) | Варианты использования | UML Use Case |
| 3 | [`03_sequence_optimize.html`](03_sequence_optimize.html) | Последовательность optimize | UML Sequence |
| 4 | [`04_class_client.html`](04_class_client.html) | Классы/модули клиента | UML Class |
| 5 | [`05_class_server.html`](05_class_server.html) | Классы/модули сервера | UML Class |
| 6 | [`06_er_conceptual.html`](06_er_conceptual.html) | Концептуальная модель данных | ER |
| 7 | [`07_er_logical.html`](07_er_logical.html) | Логическая модель данных | ER |
| 8 | [`08_er_physical.html`](08_er_physical.html) | Физическая модель (Supabase) | ER |
| 9 | [`09_components.html`](09_components.html) | Компоненты ПО | UML Component |

## Как вставить в Word

1. Открыть HTML в браузере.
2. Сделать снимок области диаграммы (Win+Shift+S) или печать в PDF.
3. Вставить в ПЗ с подписью вида: `Рисунок 2.1 — Диаграмма развёртывания`.

## Отличия от примера одногруппника

- Актёрами use case являются **Пользователь** и **Администратор**, а не Клиент/Сервер/БД (это части системы).
- В sequence и class отражены NSGA-II / VEGA / **симплекс** и сущности scenarios / runs / pareto.
- ER приведена к фактической схеме БД (включая `custom` и `simplex`).

Старые `.mmd` / `.png` удалены — источником правды считаются HTML-файлы выше.
