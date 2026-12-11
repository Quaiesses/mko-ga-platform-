import type { Algorithm, ProblemType } from "./types";

export const problemTypeLabel: Record<ProblemType, string> = {
  portfolio: "Портфель",
  linear_mo: "Линейная задача",
  zdt: "ZDT (бенчмарк)",
  custom: "Произвольная",
};

export const problemTypeHint: Record<ProblemType, string> = {
  portfolio:
    "Шаблон: max доходность, min риск по CSV доходностей. Подписи на графике можно сменить, смысл осей не меняется.",
  linear_mo:
    "Шаблон: две линейные цели по CSV коэффициентов; можно задать направления max/min.",
  zdt: "Шаблон-бенчмарк ZDT1/ZDT2 без CSV; оба критерия минимизируются.",
  custom:
    "Произвольная постановка: CSV коэффициентов двух целей, границы переменных и направление каждого критерия.",
};

export const algorithmLabel: Record<Algorithm, string> = {
  nsga2: "NSGA-II",
  vega: "VEGA",
  simplex: "Симплекс (точный)",
};

export const selectionHint: Record<Algorithm, string> = {
  nsga2: "Отбор: турнир по рангу Парето и crowding distance",
  vega: "Отбор: рулетка по подпопуляциям + архив Парето",
  simplex:
    "Точный метод для линейной задачи: ε-ограничение + симплекс (linprog)",
};

export const paramHints: Record<string, string> = {
  algorithm:
    "NSGA-II и VEGA — генетический поиск фронта. Симплекс — точный LP для линейной задачи (ε-сетка).",
  population_size:
    "Для ГА — размер популяции. Для симплекса — число точек сетки ε (рекомендуется 10–30).",
  generations:
    "Сколько раз обновляется популяция (только для ГА). Для симплекса не используется.",
  crossover_prob:
    "Вероятность скрещивания двух родителей. Типично 0.8–0.95.",
  mutation_prob:
    "Вероятность мутации гена. Слишком высокая — шум, слишком низкая — застой.",
  seed: "Зерно генератора случайных чисел. Одинаковый seed даёт воспроизводимый прогон.",
  crossover_type:
    "SBX — стандарт для вещественного кода NSGA-II. BLX-α — смешивание в расширенном интервале между родителями.",
  mutation_type:
    "Полиномиальная — классика Deb. Гауссова — нормальный шум относительно диапазона переменной.",
  crossover_eta:
    "Параметр распределения SBX. Больше значение — потомки ближе к родителям.",
  mutation_eta:
    "Параметр полиномиальной мутации. Больше значение — более мелкие изменения.",
  blend_alpha:
    "α для BLX: насколько далеко от родителей можно уйти при скрещивании (типично 0.5).",
  mutation_sigma:
    "σ гауссовой мутации как доля диапазона переменной (типично 0.05–0.2).",
};

export function directionLabel(maximize: boolean): string {
  return maximize ? "максимум" : "минимум";
}

export function ownershipLabel(isSystem: boolean): string {
  return isSystem ? "Системный" : "Пользовательский";
}
