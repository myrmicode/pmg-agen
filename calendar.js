/* ═══════════════════════════════════════════
   calendar.js — Logique calendrier partagée
══════════════════════════════════════════════ */

import {
  dateToKey, keyToDate, sameDay, lastDayOfMonth, getMondayOf,
  formatDateShort, getInitials, fullName, getAvatarColorIndex, getAvatarBgColor,
} from './data.js';

export const DAYS_FR   = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const        MONTHS_FR = [
  "janvier","février","mars","avril","mai","juin",
  "juillet","août","septembre","octobre","novembre","décembre"
];

/* ── Verrouillage du mois suivant (vue membre) ── */

export function isMonthAccessibleForMember(year, month) {
  const today    = new Date();
  const curYear  = today.getFullYear();
  const curMonth = today.getMonth();
  const day      = today.getDate();

  const offset = (year - curYear) * 12 + (month - curMonth);
  if (offset < 0)  return false;
  if (offset <= 2) return true;
  if (offset === 3) return day >= 15;
  return false;
}

export function lockedMonthMessage(targetYear, targetMonth) {
  const today    = new Date();
  const curYear  = today.getFullYear();
  const curMonth = today.getMonth();
  const offset   = (targetYear - curYear) * 12 + (targetMonth - curMonth);
  const unlockMonth = (curMonth + offset - 2) % 12;
  return `Disponible le 15 ${MONTHS_FR[unlockMonth]}`;
}

/* ── Créneaux par jour ── */

/* Tous les créneaux d'un jour, triés par heure de début. */
export function getDaySlots(dateKey, slotsMap) {
  return Object.values(slotsMap)
    .filter(s => s.date.slice(0, 10) === dateKey)
    .sort((a, b) => (a.heure_debut || "07:00").localeCompare(b.heure_debut || "07:00"));
}

/* Jours à afficher pour une semaine : lundi → vendredi, plus samedi et
   dimanche uniquement s'ils ont un créneau. */
export function getWeekDays(mondayKey, slotsMap) {
  const monday = keyToDate(mondayKey);
  const days   = [];
  for (let i = 0; i < 7; i++) {
    const day   = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const key   = dateToKey(day);
    const slots = getDaySlots(key, slotsMap);
    if (i < 5 && !slotsMap[key]) {
      slots.unshift({ id: null, date: key, inscrits: [], is_closed: false, close_reason: null, places: 2, heure_debut: null, heure_fin: null });
    }
    if (slots.length > 0) days.push({ day, key, label: DAYS_FR[i], slots });
  }
  return days;
}

/* Une semaine est passée après son vendredi, ou après son dernier jour
   de week-end ayant un créneau. */
function isWeekPast(week, slotsMap, today) {
  return !week.some((day, i) =>
    day >= today && (i < 5 || getDaySlots(dateToKey(day), slotsMap).length > 0));
}

/* ── Dots calendrier (slotsMap passé en paramètre) ── */

function getDotClassesForDay(dateKey, memberId, slotsMap, isAdminView) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const d = keyToDate(dateKey);
  if (d < today) return [];

  const classes = [];
  for (const slot of getDaySlots(dateKey, slotsMap)) {
    if (slot.is_closed) { classes.push("dot-red"); continue; }
    const max = slot.places || 2;
    if (!isAdminView && memberId && slot.inscrits && slot.inscrits.some(m => m.id === memberId)) {
      classes.push("dot-orange");
    } else if (slot.inscrits && slot.inscrits.length >= max) {
      classes.push("dot-gray");
    } else {
      classes.push("dot-green");
    }
  }
  return classes;
}

export function getDotClass(dateKey, memberId, slotsMap) {
  return getDotClassesForDay(dateKey, memberId, slotsMap, false)[0] ?? null;
}

export function getDotClassAdmin(dateKey, slotsMap) {
  return getDotClassesForDay(dateKey, null, slotsMap, true)[0] ?? null;
}

/* ── Grille mensuelle ── */

export function buildMonthWeeks(year, month) {
  const first  = new Date(year, month, 1);
  const last   = lastDayOfMonth(year, month);
  const cursor = getMondayOf(first);
  const weeks  = [];

  while (cursor <= last) {
    const week = [];
    for (let i = 0; i < 7; i++) {
      week.push(new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + i));
    }
    weeks.push(week);
    cursor.setDate(cursor.getDate() + 7);
  }
  return weeks;
}

export function renderCalendarGrid(container, year, month, memberId, selectedWeek, onWeekClick, slotsMap) {
  container.innerHTML = "";
  const today       = new Date(); today.setHours(0, 0, 0, 0);
  const weeks       = buildMonthWeeks(year, month);
  const isAdminView = (memberId === null);

  for (const week of weeks) {
    const weekRow   = document.createElement("div");
    weekRow.className = "cal-week";

    const monday    = week[0];
    const mondayKey = dateToKey(monday);
    const isPast    = isWeekPast(week, slotsMap, today);

    const weekYear  = monday.getFullYear();
    const weekMonth = monday.getMonth();
    // Une semaine "à cheval" dont le lundi appartient au mois précédent
    // (ex : lundi 31 août pour la semaine du 1er septembre) ne doit
    // jamais être verrouillée : ce mois précédent est forcément déjà
    // accessible (il est passé ou en cours), seul un mois SUIVANT
    // peut être verrouillé.
    const isPrevMonthPadding = weekYear < year || (weekYear === year && weekMonth < month);
    const isLocked  = !isAdminView &&
                      weekMonth !== month &&
                      !isPrevMonthPadding &&
                      !isMonthAccessibleForMember(weekYear, weekMonth);

    if (isPast)   weekRow.classList.add("week-past");
    if (isLocked) weekRow.classList.add("week-locked");
    if (selectedWeek === mondayKey) weekRow.classList.add("week-selected");

    if (!isPast && !isLocked) {
      weekRow.addEventListener("click", () => onWeekClick(mondayKey));
    }

    for (const day of week) {
      const dayEl = document.createElement("div");
      dayEl.className = "cal-day";
      if (day.getMonth() !== month) dayEl.classList.add("other-month");
      if (sameDay(day, today))      dayEl.classList.add("today");

      const numEl = document.createElement("div");
      numEl.className   = "cal-day-num";
      numEl.textContent = day.getDate();
      dayEl.appendChild(numEl);

      if (!isPast) {
        const key = dateToKey(day);
        const dotClasses = getDotClassesForDay(key, memberId, slotsMap, isAdminView);
        if (dotClasses.length > 0) {
          const dotsEl = document.createElement("div");
          dotsEl.className = "cal-day-dots";
          dotClasses.forEach(cls => {
            const dot = document.createElement("div");
            dot.className = `cal-day-dot ${cls}`;
            dotsEl.appendChild(dot);
          });
          dayEl.appendChild(dotsEl);
        }
      }

      weekRow.appendChild(dayEl);
    }

    container.appendChild(weekRow);
  }
}

export function refreshDots(calBody, year, month, memberId, slotsMap) {
  const isAdminView = (memberId === null);
  const today       = new Date(); today.setHours(0, 0, 0, 0);
  const allWeeks    = buildMonthWeeks(year, month);
  const weekRows    = calBody.querySelectorAll(".cal-week");

  weekRows.forEach((weekRow, wi) => {
    const weekDates = allWeeks[wi];
    if (!weekDates) return;
    if (isWeekPast(weekDates, slotsMap, today)) return;

    weekRow.querySelectorAll(".cal-day").forEach((dayEl, di) => {
      const day = weekDates[di];
      if (!day) return;

      const existing = dayEl.querySelector(".cal-day-dots");
      if (existing) existing.remove();

      const key = dateToKey(day);
      const dotClasses = getDotClassesForDay(key, memberId, slotsMap, isAdminView);
      if (dotClasses.length > 0) {
        const dotsEl = document.createElement("div");
        dotsEl.className = "cal-day-dots";
        dotClasses.forEach(cls => {
          const dot = document.createElement("div");
          dot.className = `cal-day-dot ${cls}`;
          dotsEl.appendChild(dot);
        });
        dayEl.appendChild(dotsEl);
      }
    });
  });
}

/* ── Label semaine ── */

export function weekRangeLabel(weekDays) {
  const fmt = d => `${d.getDate()} ${MONTHS_FR[d.getMonth()]}`;
  return `Semaine du ${fmt(weekDays[0].day)} au ${fmt(weekDays[weekDays.length - 1].day)}`;
}

/* ── Badges ── */

export function buildMemberBadge(slot, memberId) {
  const today    = new Date(); today.setHours(0, 0, 0, 0);
  const slotDate = keyToDate(slot.date);

  if (slotDate < today)   return `<span class="badge badge-gray">Passé</span>`;
  if (slot.is_closed)     return `<span class="badge badge-red"><i class="ti ti-x"></i> Fermé</span>`;

  const count     = slot.inscrits ? slot.inscrits.length : 0;
  const isInscrit = slot.inscrits && slot.inscrits.some(m => m.id === memberId);

  if (isInscrit)                return `<span class="badge badge-orange">✓ Inscrit</span>`;
  if (count >= slot.places)     return `<span class="badge badge-gray">Complet</span>`;
  const free = slot.places - count;
  return `<span class="badge badge-green">${free} place${free > 1 ? "s" : ""}</span>`;
}

export function buildAdminBadge(slot) {
  if (slot.is_closed) return `<span class="badge badge-red"><i class="ti ti-x"></i> Fermé</span>`;
  const count = slot.inscrits ? slot.inscrits.length : 0;
  if (count >= slot.places)   return `<span class="badge badge-gray">Complet</span>`;
  const free = slot.places - count;
  return `<span class="badge badge-green">${free} place${free > 1 ? "s" : ""}</span>`;
}

/* ── Ligne inscrit ── */

export function buildInscritRow(member, isMe, showRemove, slotId) {
  const idx        = getAvatarColorIndex(member.id);
  const init       = getInitials(fullName(member));
  const youTag     = isMe ? `<span class="you-tag">(vous)</span>` : "";
  const tel        = member.tel
    ? `<a class="inscrit-tel" href="tel:${member.tel.replace(/\s/g, "")}">${member.tel}</a>`
    : "";
  const removeBtn  = showRemove
    ? `<button class="btn-remove-inscrit"
         data-action="remove"
         data-slot-id="${slotId}"
         data-member-id="${member.id}"
         title="Retirer ${fullName(member)}">
         <i class="ti ti-x"></i>
       </button>`
    : "";

  return `
    <div class="inscrit-row">
      <div class="inscrit-avatar av-${idx}" style="background:${getAvatarBgColor(idx)}">${init}</div>
      <div class="inscrit-info">
        <div class="inscrit-name">${fullName(member)}${youTag}</div>
        ${tel}
      </div>
      ${removeBtn}
    </div>`;
}
