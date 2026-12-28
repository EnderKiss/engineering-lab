const button = document.querySelector("#language");
const translations = [...document.querySelectorAll("[data-en]")].map(element => ({
  element,
  vi: element.textContent,
  en: element.dataset.en,
}));

function setLanguage(lang) {
  document.documentElement.lang = lang;
  document.querySelector("#download").href = "Tran-Trung-Hieu-" + lang.toUpperCase() + ".pdf";
  for (const item of translations) item.element.textContent = item[lang];
  button.lang = lang === "vi" ? "en" : "vi";
  button.textContent = button.lang.toUpperCase();
  button.setAttribute("aria-label", lang === "vi" ? "Switch to English" : "Chuyển sang tiếng Việt");
}

button.onclick = () => {
  const url = new URL(location.href);
  const next = button.lang;
  if (next === "en") url.searchParams.set("lang", next);
  else url.searchParams.delete("lang");
  history.replaceState(null, "", url);
  setLanguage(next);
};
setLanguage(new URLSearchParams(location.search).get("lang") === "en" ? "en" : "vi");
button.hidden = false;

const printButton = document.querySelector(".print");
printButton.onclick = () => window.print();
printButton.hidden = false;
