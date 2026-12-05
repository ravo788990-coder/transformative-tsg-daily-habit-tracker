(() => {
  "use strict";

  const STORAGE_KEY = "transformativeTSGHabitTracker_v1";
  const $ = (selector) => document.querySelector(selector);
  const today = () => dateKey(new Date());
  const dateKey = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };
  const parseKey = (key) => {
    const [y, m, d] = key.split("-").map(Number);
    return new Date(y, m - 1, d);
  };

  const defaultState = {
    habits: [],
    completions: {},
    darkMode: false,
    viewedMonth: new Date().getMonth(),
    viewedYear: new Date().getFullYear()
  };

  let state = loadState();
  let editingHabitId = null;
  let toastTimer = null;

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!saved || !Array.isArray(saved.habits)) return structuredClone(defaultState);
      return { ...structuredClone(defaultState), ...saved, completions: saved.completions || {} };
    } catch (error) {
      console.warn("Could not read saved tracker data:", error);
      return structuredClone(defaultState);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      showToast("Your browser could not save this change. Check storage settings.");
      console.error(error);
    }
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[char]));
  }

  function completionFor(dayKey) {
    const done = state.completions[dayKey] || [];
    const validDone = done.filter(id => state.habits.some(h => h.id === id));
    return { done: validDone.length, total: state.habits.length, percent: state.habits.length ? Math.round(validDone.length / state.habits.length * 100) : 0 };
  }

  function setCompletion(habitId, dayKey, isDone) {
    const current = new Set(state.completions[dayKey] || []);
    if (isDone) current.add(habitId); else current.delete(habitId);
    state.completions[dayKey] = [...current];
    saveState();
  }

  function iconFor(category) {
    return ({ "Personal growth": "✧", Health: "♡", Fitness: "⌁", Productivity: "◷", Learning: "✎", Lifestyle: "☼" })[category] || "✳";
  }

  function renderToday() {
    const key = today();
    const stats = completionFor(key);
    $("#progressPercent").textContent = `${stats.percent}%`;
    $("#progressRing").style.setProperty("--progress", `${stats.percent}%`);
    $("#progressRing").setAttribute("aria-label", `${stats.percent} percent complete`);
    $("#completedCount").textContent = stats.done;
    $("#totalCount").textContent = stats.total;
    $("#progressMessage").textContent = stats.total === 0 ? "Add a habit to begin your journey." :
      stats.percent === 100 ? "Beautiful work. You showed up for yourself." :
      stats.percent >= 50 ? "You're building lovely momentum. Keep going." : "One small win can change the feel of your day.";

    const list = $("#habitList");
    list.innerHTML = "";
    state.habits.forEach(habit => {
      const done = (state.completions[key] || []).includes(habit.id);
      const row = document.createElement("article");
      row.className = `habit-item${done ? " completed" : ""}`;
      row.innerHTML = `
        <button class="habit-check" data-action="toggle" data-id="${habit.id}" aria-label="${done ? "Mark incomplete" : "Mark complete"}">${done ? "✓" : ""}</button>
        <span class="habit-icon" aria-hidden="true">${iconFor(habit.category)}</span>
        <div class="habit-info"><strong>${escapeHTML(habit.name)}</strong><small>${escapeHTML(habit.category)}</small></div>
        <div class="habit-actions">
          <button data-action="edit" data-id="${habit.id}" aria-label="Edit ${escapeHTML(habit.name)}" title="Edit">✎</button>
          <button data-action="delete" data-id="${habit.id}" aria-label="Delete ${escapeHTML(habit.name)}" title="Delete">×</button>
        </div>`;
      list.appendChild(row);
    });
    $("#emptyState").classList.toggle("show", state.habits.length === 0);
  }

  function startOfWeek(date) {
    const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = (result.getDay() + 6) % 7;
    result.setDate(result.getDate() - day);
    return result;
  }

  function renderWeek() {
    const start = startOfWeek(new Date());
    const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const grid = $("#weekGrid");
    grid.innerHTML = "";
    let sum = 0, possible = 0;
    for (let i = 0; i < 7; i++) {
      const date = new Date(start);
      date.setDate(start.getDate() + i);
      const key = dateKey(date);
      const stats = completionFor(key);
      const card = document.createElement("div");
      card.className = `day-card${key === today() ? " today" : ""}`;
      card.innerHTML = `<strong>${names[i]}</strong><b>${date.getDate()}</b><span class="day-dot${stats.done ? " has-progress" : ""}" title="${stats.done} habits completed"></span><small>${stats.total ? stats.percent + "%" : "—"}</small>`;
      grid.appendChild(card);
      sum += stats.done;
      possible += stats.total;
    }
    const percent = possible ? Math.round(sum / possible * 100) : 0;
    $("#weekPercent").textContent = `${percent}%`;
    $("#weekSummary").textContent = possible ? `${sum} of ${possible} possible habit check-ins completed this week.` : "Add habits to start seeing your weekly progress.";
  }

  function renderMonth() {
    const year = state.viewedYear, month = state.viewedMonth;
    const first = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    $("#monthName").textContent = first.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const grid = $("#calendarGrid");
    grid.innerHTML = "";
    const offset = (first.getDay() + 6) % 7;
    for (let i = 0; i < offset; i++) {
      const blank = document.createElement("span");
      blank.className = "calendar-day blank";
      grid.appendChild(blank);
    }
    let doneTotal = 0, possibleTotal = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, month, day);
      const key = dateKey(date);
      const stats = completionFor(key);
      doneTotal += stats.done;
      possibleTotal += stats.total;
      const cell = document.createElement("span");
      cell.className = `calendar-day${key === today() ? " today" : ""}${stats.done ? " has-progress" : ""}`;
      cell.textContent = day;
      cell.title = `${stats.done} of ${stats.total} habits completed`;
      grid.appendChild(cell);
    }
    const percent = possibleTotal ? Math.round(doneTotal / possibleTotal * 100) : 0;
    $("#monthPercent").textContent = `${percent}%`;
    $("#monthSummary").textContent = possibleTotal ? `${doneTotal} of ${possibleTotal} possible habit check-ins completed this month.` : "Every check-in is a step forward. Add your first habit.";
  }

  function renderAll() {
    renderToday();
    renderWeek();
    renderMonth();
    $("#friendlyDate").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });
    $("#todayLabel").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
  }

  function openModal(habit = null) {
    editingHabitId = habit ? habit.id : null;
    $("#modalTitle").textContent = habit ? "Edit your habit" : "Add a habit";
    $("#habitName").value = habit ? habit.name : "";
    $("#habitCategory").value = habit ? habit.category : "Personal growth";
    $("#habitModal").classList.remove("hidden");
    $("#habitName").focus();
  }
  function closeModal() {
    $("#habitModal").classList.add("hidden");
    $("#habitForm").reset();
    editingHabitId = null;
  }

  function showToast(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
  }

  function showView(view) {
    const views = { today: "#todayView", week: "#weekView", month: "#monthView" };
    Object.entries(views).forEach(([name, selector]) => $(selector).classList.toggle("hidden", name !== view));
    document.querySelectorAll(".nav-link").forEach(button => button.classList.toggle("active", button.dataset.view === view));
    $("#pageTitle").textContent = ({ today: "Today, made intentional.", week: "Your week, at a glance.", month: "Look how far you've come." })[view];
    $("#sidebar").classList.remove("open");
  }

  $("#habitForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const name = $("#habitName").value.trim();
    const category = $("#habitCategory").value;
    if (!name) return;
    if (editingHabitId) {
      const habit = state.habits.find(item => item.id === editingHabitId);
      if (habit) { habit.name = name; habit.category = category; }
      showToast("Habit updated.");
    } else {
      if (state.habits.length >= 10) { showToast("You can track up to 10 habits. Keep your routine focused."); return; }
      state.habits.push({ id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random())), name, category });
      showToast("A new habit added. You've got this!");
    }
    saveState(); closeModal(); renderAll();
  });

  $("#habitList").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const habit = state.habits.find(item => item.id === button.dataset.id);
    if (!habit) return;
    const action = button.dataset.action;
    if (action === "toggle") {
      const done = (state.completions[today()] || []).includes(habit.id);
      setCompletion(habit.id, today(), !done);
      renderAll();
      if (!done) showToast("Nice work. One small win!");
    } else if (action === "edit") {
      openModal(habit);
    } else if (action === "delete") {
      if (!confirm(`Delete "${habit.name}"? Its saved check-ins will also be removed.`)) return;
      state.habits = state.habits.filter(item => item.id !== habit.id);
      Object.keys(state.completions).forEach(key => {
        state.completions[key] = (state.completions[key] || []).filter(id => id !== habit.id);
      });
      saveState(); renderAll(); showToast("Habit deleted.");
    }
  });

  ["#addHabitTop", "#addHabitInline", "#emptyAdd"].forEach(selector => $(selector).addEventListener("click", () => openModal()));
  ["#closeModal", "#cancelModal"].forEach(selector => $(selector).addEventListener("click", closeModal));
  $("#habitModal").addEventListener("click", event => { if (event.target === $("#habitModal")) closeModal(); });
  document.addEventListener("keydown", event => { if (event.key === "Escape") closeModal(); });

  document.querySelectorAll(".nav-link").forEach(button => button.addEventListener("click", () => showView(button.dataset.view)));
  $("#prevMonth").addEventListener("click", () => {
    state.viewedMonth--; if (state.viewedMonth < 0) { state.viewedMonth = 11; state.viewedYear--; }
    saveState(); renderMonth();
  });
  $("#nextMonth").addEventListener("click", () => {
    state.viewedMonth++; if (state.viewedMonth > 11) { state.viewedMonth = 0; state.viewedYear++; }
    saveState(); renderMonth();
  });
  $("#themeToggle").addEventListener("click", () => {
    state.darkMode = !state.darkMode;
    document.body.classList.toggle("dark", state.darkMode);
    saveState();
  });
  $("#mobileMenu").addEventListener("click", () => $("#sidebar").classList.toggle("open"));

  const quotes = [
    "You don't have to do everything. Just begin with one thing.",
    "Small steps, repeated often, create meaningful change.",
    "Consistency is choosing to begin again, even after a pause.",
    "Make room for progress, not perfection.",
    "The life you want is shaped by the little things you do today."
  ];
  const dayIndex = Math.floor(new Date().setHours(0,0,0,0) / 86400000) % quotes.length;
  $("#dailyQuote").textContent = quotes[dayIndex];
  document.body.classList.toggle("dark", Boolean(state.darkMode));
  renderAll();
})(); 
