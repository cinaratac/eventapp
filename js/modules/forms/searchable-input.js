function normalizeText(value) {
  return (value || "")
    .replace(/I/g, "i")
    .replace(/\u0131/g, "i")
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshteinDistance(a, b) {
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const matrix = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));

  for (let i = 0; i <= a.length; i += 1) matrix[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) matrix[0][j] = j;

  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const substitutionCost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + substitutionCost
      );
    }
  }

  return matrix[a.length][b.length];
}

function scoreOption(query, option) {
  const normalizedQuery = normalizeText(query);
  const normalizedOption = normalizeText(option);

  if (!normalizedQuery) return 0;
  if (normalizedOption === normalizedQuery) return 1000;

  if (normalizedOption.startsWith(normalizedQuery)) {
    return 900 - (normalizedOption.length - normalizedQuery.length);
  }

  const words = normalizedOption.split(" ");
  const wordStarts = words.some((word) => word.startsWith(normalizedQuery));
  if (wordStarts) return 780;

  const includesIndex = normalizedOption.indexOf(normalizedQuery);
  if (includesIndex !== -1) return 700 - includesIndex;

  const distance = levenshteinDistance(normalizedQuery, normalizedOption.slice(0, normalizedQuery.length + 3));
  if (distance <= 2) return 520 - distance * 40;

  return -1;
}

function rankOptions(options, query) {
  const normalizedQuery = normalizeText(query);
  const sortedAlphabetically = [...options].sort((a, b) => a.localeCompare(b, "tr"));

  if (!normalizedQuery) return sortedAlphabetically;

  return sortedAlphabetically
    .map((option) => ({ option, score: scoreOption(normalizedQuery, option) }))
    .filter((item) => item.score >= 0)
    .sort((a, b) => b.score - a.score || a.option.localeCompare(b.option, "tr"))
    .map((item) => item.option);
}

export function findCanonicalOption(value, options) {
  const normalizedValue = normalizeText(value);
  if (!normalizedValue) return "";

  return options.find((option) => normalizeText(option) === normalizedValue) || "";
}

export function createSearchableInput({
  input,
  getOptions,
  maxResults = 8,
  emptyListText = "Gosterilecek secenek yok.",
  noResultText = "Eslesen secenek bulunamadi.",
  onSelect,
  clearIfNoCanonicalMatch = false,
  restoreLastSelectedOnInvalid = false
}) {
  if (!input) {
    throw new Error("createSearchableInput icin gecerli bir input gereklidir.");
  }

  const parentLabel = input.closest("label");
  if (!parentLabel) {
    throw new Error("Searchable input sadece label icinde kullanilabilir.");
  }

  parentLabel.classList.add("searchable-field");

  const optionsList = document.createElement("ul");
  optionsList.className = "search-options";
  optionsList.hidden = true;
  parentLabel.appendChild(optionsList);

  let renderedOptions = [];
  let activeIndex = -1;
  let lastSelectedValue = "";

  function getCurrentOptions() {
    const options = getOptions() || [];
    return [...new Set(options.filter(Boolean))];
  }

  function hideOptions() {
    optionsList.hidden = true;
    activeIndex = -1;
  }

  function setValue(value, { triggerSelect = true } = {}) {
    input.value = value || "";
    lastSelectedValue = value || "";
    hideOptions();
    if (triggerSelect && typeof onSelect === "function") {
      onSelect(value || "");
    }
  }

  function render(query = input.value) {
    const options = getCurrentOptions();
    const rankedOptions = rankOptions(options, query).slice(0, maxResults);

    renderedOptions = rankedOptions;
    activeIndex = rankedOptions.length > 0 ? 0 : -1;
    optionsList.innerHTML = "";

    if (options.length === 0) {
      const empty = document.createElement("li");
      empty.className = "search-option empty";
      empty.textContent = emptyListText;
      optionsList.appendChild(empty);
      optionsList.hidden = false;
      return;
    }

    if (rankedOptions.length === 0) {
      const empty = document.createElement("li");
      empty.className = "search-option empty";
      empty.textContent = noResultText;
      optionsList.appendChild(empty);
      optionsList.hidden = false;
      return;
    }

    rankedOptions.forEach((option, index) => {
      const item = document.createElement("li");
      item.className = `search-option${index === activeIndex ? " active" : ""}`;
      item.textContent = option;
      item.dataset.value = option;

      item.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        setValue(option);
      });

      item.addEventListener("click", (event) => {
        event.preventDefault();
        setValue(option);
      });

      optionsList.appendChild(item);
    });

    optionsList.hidden = false;
  }

  function updateActiveOption() {
    const children = optionsList.querySelectorAll(".search-option");
    children.forEach((child, index) => {
      if (child.classList.contains("empty")) return;
      child.classList.toggle("active", index === activeIndex);
      if (index === activeIndex) {
        child.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function selectActiveOption() {
    if (activeIndex < 0 || activeIndex >= renderedOptions.length) return false;
    setValue(renderedOptions[activeIndex]);
    return true;
  }

  function syncCanonicalValue() {
    const canonical = findCanonicalOption(input.value, getCurrentOptions());
    if (canonical) {
      input.value = canonical;
      lastSelectedValue = canonical;
      return;
    }

    if (!clearIfNoCanonicalMatch) return;

    if (restoreLastSelectedOnInvalid && lastSelectedValue) {
      input.value = lastSelectedValue;
      return;
    }

    input.value = "";
  }

  input.addEventListener("focus", () => {
    render();
  });

  input.addEventListener("click", () => {
    render(input.value);
  });

  input.addEventListener("input", () => {
    render(input.value);
  });

  input.addEventListener("keydown", (event) => {
    if (optionsList.hidden) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (renderedOptions.length === 0) return;
      activeIndex = (activeIndex + 1) % renderedOptions.length;
      updateActiveOption();
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (renderedOptions.length === 0) return;
      activeIndex = activeIndex <= 0 ? renderedOptions.length - 1 : activeIndex - 1;
      updateActiveOption();
      return;
    }

    if (event.key === "Enter") {
      if (selectActiveOption()) event.preventDefault();
      return;
    }

    if (event.key === "Escape") {
      hideOptions();
    }
  });

  input.addEventListener("blur", () => {
    setTimeout(() => {
      syncCanonicalValue();
      hideOptions();
    }, 120);
  });

  return {
    refresh() {
      render(input.value);
    },
    setValue,
    getCanonicalValue() {
      return findCanonicalOption(input.value, getCurrentOptions());
    },
    clear() {
      setValue("", { triggerSelect: false });
    }
  };
}
