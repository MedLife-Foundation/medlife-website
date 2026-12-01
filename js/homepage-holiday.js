(() => {
  // The 2026 holiday season and New Year countdown use Damascus midnight (UTC+3).
  const startsAt = Date.parse("2026-12-01T00:00:00+03:00");
  const newYearAt = Date.parse("2027-01-01T00:00:00+03:00");
  const endsAt = Date.parse("2027-01-08T00:00:00+03:00");
  const now = Date.now();
  if (now < startsAt || now >= endsAt) return;

  const hero = document.querySelector(".ml-hero");
  if (!hero) return;
  const greeting = hero.querySelector(".ml-holiday-greeting");
  const countdown = hero.querySelector(".ml-holiday-countdown");
  const newYear = hero.querySelector(".ml-holiday-new-year");
  const logo = hero.querySelector(".ml-logo-source");
  const art = hero.querySelector(".ml-holiday-art");
  const tree = hero.querySelector(".ml-holiday-tree");
  const units = [...hero.querySelectorAll("[data-holiday-unit]")];
  const number = new Intl.NumberFormat("ar-SY", {
    numberingSystem: "arab",
    minimumIntegerDigits: 2,
    useGrouping: false
  });

  hero.classList.add("ml-holiday-active");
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

  let timer;
  function update() {
    clearTimeout(timer);
    const currentTime = Date.now();
    if (currentTime >= endsAt) {
      hero.classList.remove("ml-holiday-active");
      greeting.hidden = true;
      countdown.hidden = true;
      newYear.hidden = true;
      art.hidden = true;
      logo.hidden = false;
      document.removeEventListener("visibilitychange", update);
      return;
    }

    if (currentTime >= newYearAt) {
      countdown.hidden = true;
      newYear.hidden = false;
      timer = setTimeout(update, endsAt - currentTime);
      return;
    }

    countdown.hidden = false;
    newYear.hidden = true;
    const remaining = Math.ceil((newYearAt - currentTime) / 1000);
    const values = {
      days: Math.floor(remaining / 86400),
      hours: Math.floor(remaining / 3600) % 24,
      minutes: Math.floor(remaining / 60) % 60,
      seconds: remaining % 60
    };
    for (const unit of units) {
      const text = number.format(values[unit.dataset.holidayUnit]);
      if (unit.textContent !== text) unit.textContent = text;
    }

    timer = setTimeout(update, (newYearAt - currentTime) % 1000 || 1000);
  }

  document.addEventListener("visibilitychange", update);
  update();
})();
