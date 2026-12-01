(() => {
  // Dates use midnight in Damascus (UTC+3) for the 2026 holiday season.
  const startsAt = Date.parse("2026-12-01T00:00:00+03:00");
  const greetingsAt = Date.parse("2026-12-24T00:00:00+03:00");
  const newYearAt = Date.parse("2027-01-01T00:00:00+03:00");
  const endsAt = Date.parse("2027-01-08T00:00:00+03:00");
  const now = Date.now();
  if (now < startsAt || now >= endsAt) return;

  const documentRoot = document.documentElement;
  const hero = document.querySelector("[data-holiday-hero]");
  const homepage = hero ? configureHomepage(hero) : null;
  documentRoot.classList.add("medlife-holiday-site");

  let timer;
  function update() {
    clearTimeout(timer);
    const currentTime = Date.now();
    if (currentTime < startsAt || currentTime >= endsAt) {
      documentRoot.classList.remove("medlife-holiday-site");
      homepage?.reset();
      document.removeEventListener("visibilitychange", update);
      return;
    }

    const nextUpdate = homepage?.render(currentTime) ?? 86400000;
    timer = setTimeout(update, Math.min(endsAt - currentTime, nextUpdate));
  }

  function configureHomepage(section) {
    const greeting = section.querySelector(".ml-holiday-greeting");
    const countdown = section.querySelector(".ml-holiday-countdown");
    const newYear = section.querySelector(".ml-holiday-new-year");
    const logo = section.querySelector(".ml-logo-source");
    const art = section.querySelector(".ml-holiday-art");
    const tree = section.querySelector(".ml-holiday-tree");
    const units = [...section.querySelectorAll("[data-holiday-unit]")];
    const formatter = new Intl.NumberFormat("en-US", {
      minimumIntegerDigits: 2,
      useGrouping: false
    });

    section.classList.add("ml-holiday-active");
    greeting.hidden = false;
    logo.hidden = true;
    art.hidden = false;
    tree.addEventListener("error", () => {
      art.hidden = true;
      logo.hidden = false;
    }, { once: true });
    tree.sizes = "(max-width: 500px) 125px, (max-width: 760px) 160px, (max-width: 1050px) 300px, 400px";
    tree.srcset = "/images/medlife-christmas-tree-320.webp 320w, /images/medlife-christmas-tree-560.webp 560w";
    tree.src = "/images/medlife-christmas-tree-560.webp";

    return {
      render(currentTime) {
        const greetingText = currentTime >= greetingsAt ? "ميلاد مجيد وكل عام وأنتم بخير" : "موسم الأعياد";
        if (greeting.textContent !== greetingText) greeting.textContent = greetingText;

        const newYearStarted = currentTime >= newYearAt;
        countdown.hidden = newYearStarted;
        newYear.hidden = !newYearStarted;
        if (newYearStarted) return endsAt - currentTime;

        const remaining = Math.ceil((newYearAt - currentTime) / 1000);
        const values = {
          days: Math.floor(remaining / 86400),
          hours: Math.floor(remaining / 3600) % 24,
          minutes: Math.floor(remaining / 60) % 60,
          seconds: remaining % 60
        };
        for (const unit of units) {
          const text = formatter.format(values[unit.dataset.holidayUnit]);
          if (unit.textContent !== text) unit.textContent = text;
        }
        return (newYearAt - currentTime) % 1000 || 1000;
      },
      reset() {
        section.classList.remove("ml-holiday-active");
        greeting.hidden = true;
        countdown.hidden = true;
        newYear.hidden = true;
        art.hidden = true;
        logo.hidden = false;
      }
    };
  }

  document.addEventListener("visibilitychange", update);
  update();
})();
