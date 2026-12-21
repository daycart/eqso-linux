import { useLanguage } from "@/i18n/LanguageProvider";

export function LanguageToggle() {
  const { language, setLanguage, t } = useLanguage();
  const nextLanguage = language === "es" ? "en" : "es";

  return (
    <button
      type="button"
      onClick={() => setLanguage(nextLanguage)}
      aria-label={t(language === "es" ? "language.switchToEnglish" : "language.switchToSpanish")}
      aria-pressed={language === "en"}
      data-testid="button-language-toggle"
      className="flex items-center gap-1.5 rounded-md border border-gray-700 px-2.5 py-1.5 text-[11px] font-semibold tracking-wide text-gray-300 transition-colors hover:border-gray-500 hover:bg-gray-800"
    >
      <span className={language === "es" ? "text-primary" : ""}>ES</span>
      <span className="text-gray-600" aria-hidden="true">/</span>
      <span className={language === "en" ? "text-primary" : ""}>EN</span>
    </button>
  );
}
