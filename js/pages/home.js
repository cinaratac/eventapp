import { setupLoginModal } from "../modules/auth/login-modal.js";
import { applyTranslations, getCurrentLanguage, onLanguageChange, setCurrentLanguage } from "../modules/i18n/language.js";

function setupLanguageSwitcher() {
  const languageToggle = document.getElementById("languageToggle");
  const languageDropdown = document.getElementById("languageDropdown");
  const languageCurrentLabel = document.getElementById("languageCurrentLabel");
  const languageOptions = Array.from(document.querySelectorAll(".language-option"));

  applyTranslations(document);

  if (!languageToggle || !languageDropdown || !languageCurrentLabel) return;

  function closeLanguageDropdown() {
    languageDropdown.classList.remove("open");
    languageToggle.setAttribute("aria-expanded", "false");
  }

  function updateLanguageUI(language) {
    languageCurrentLabel.textContent = String(language || "tr").toUpperCase();
    languageOptions.forEach((option) => {
      const isActive = option.dataset.language === language;
      option.classList.toggle("active", isActive);
      option.setAttribute("aria-selected", String(isActive));
    });
  }

  languageToggle.addEventListener("click", (event) => {
    event.stopPropagation();
    const isOpen = languageDropdown.classList.contains("open");
    if (isOpen) {
      closeLanguageDropdown();
      return;
    }
    languageDropdown.classList.add("open");
    languageToggle.setAttribute("aria-expanded", "true");
  });

  languageOptions.forEach((option) => {
    option.addEventListener("click", () => {
      const nextLanguage = option.dataset.language || "tr";
      setCurrentLanguage(nextLanguage);
      closeLanguageDropdown();
    });
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".language-switch")) {
      closeLanguageDropdown();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeLanguageDropdown();
  });

  updateLanguageUI(getCurrentLanguage());

  onLanguageChange((language) => {
    updateLanguageUI(language);
  });
}

setupLanguageSwitcher();
setupLoginModal();
