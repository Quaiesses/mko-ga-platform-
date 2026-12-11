export default function HelpPage() {
  return (
    <div>
      <div className="section">
        <h1 className="font-display text-3xl">Справка</h1>
        <p className="section-desc !mb-0">
          Краткое руководство по работе с платформой.
        </p>
      </div>

      <div className="space-y-5">
        <section className="panel space-y-2">
          <h2 className="font-display text-xl">Сценарии</h2>
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            Постановка задачи хранится как сценарий. Системные сценарии задают
            готовые постановки (портфель, линейная задача, ZDT); пользовательские —
            собственные модели. Тип «Произвольная» позволяет задать имена критериев,
            направления max/min, границы переменных и CSV с коэффициентами.
          </p>
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            Системный сценарий запускается как есть; для изменения создайте
            редактируемую копию. Формат CSV отображается при загрузке файла. В
            портфеле первая цель — максимум доходности, вторая — минимум риска.
          </p>
        </section>

        <section className="panel space-y-2">
          <h2 className="font-display text-xl">Алгоритмы</h2>
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            NSGA-II отбирает решения по рангу Парето и crowding distance. VEGA
            разделяет популяцию на подпопуляции по числу критериев. Для ГА
            доступны кроссовер SBX или BLX-α и мутация полиномиальная или
            гауссова.
          </p>
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            Для линейной (и произвольной линейной) задачи доступен точный метод
            — симплекс: сетка ε-ограничений, каждая скаляризация решается как
            ЛП. Сравните его с NSGA-II/VEGA на странице «Сравнение».
          </p>
        </section>

        <section className="panel space-y-2">
          <h2 className="font-display text-xl">Результаты и экспорт</h2>
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            Фронт Парето — множество недоминируемых решений: улучшение одного
            критерия неизбежно ухудшает другой. CSV содержит значения целей и
            переменных; PNG — график; PDF — отчёт прогона. На странице сравнения
            накладываются два прогона одного сценария (алгоритм и параметры могут
            различаться).
          </p>
        </section>

        <section className="panel space-y-2">
          <h2 className="font-display text-xl">Доступ</h2>
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            Пользователь управляет своими сценариями и прогонами; системные
            постановки доступны для запуска и копирования. Администратор видит
            статистику, управляет учётными записями и редактирует системные
            сценарии.
          </p>
        </section>
      </div>
    </div>
  );
}
