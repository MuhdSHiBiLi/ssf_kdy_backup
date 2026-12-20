const { getDatabase } = require("../config/database");

const MALAYALAM_MONTHS = [
    "ജനുവരി",
    "ഫെബ്രുവരി",
    "മാർച്ച്",
    "ഏപ്രിൽ",
    "മേയ്",
    "ജൂൺ",
    "ജൂലൈ",
    "ഓഗസ്റ്റ്",
    "സെപ്റ്റംബർ",
    "ഒക്ടോബർ",
    "നവംബർ",
    "ഡിസംബർ",
];

const MALAYALAM_WEEKDAYS = {
    Sun: "ഞായറാഴ്ച",
    Mon: "തിങ്കളാഴ്ച",
    Tue: "ചൊവ്വാഴ്ച",
    Wed: "ബുധനാഴ്ച",
    Thu: "വ്യാഴാഴ്ച",
    Fri: "വെള്ളിയാഴ്ച",
    Sat: "ശനിയാഴ്ച",
};

let cachedEventRow = null;

function formatEventStatus(row) {
    const eventDate = row?.event_date || "2026-12-11";
    const eventTime = row?.event_time || "18:00";
    const venue = row?.venue || "Morayur";
    const eventIso = `${eventDate}T${eventTime}:00+05:30`;

    const targetMs = Date.parse(eventIso);
    const serverNowMs = Date.now();
    const hasBegun = Number.isFinite(targetMs) ? serverNowMs >= targetMs : false;

    return {
        eventDate,
        eventTime,
        eventIso,
        venue,
        updatedBy: row?.updated_by || null,
        updatedAt: row?.updated_at || null,
        registrationPaused: Boolean(row?.registration_paused),
        allowExistingInProgress: Boolean(row?.allow_existing_in_progress),
        userSessionEpoch: Number(row?.user_session_epoch || 1),
        adminSessionEpoch: Number(row?.admin_session_epoch || 1),
        serverNowIso: new Date(serverNowMs).toISOString(),
        hasBegun,
    };
}

function formatMalayalamDetails(status) {
    const eventDate = status?.eventDate || "2026-12-11";
    const eventTime = status?.eventTime || "18:00";
    const venueRaw = status?.venue || "Morayur";

    let dateText = "ഡിസംബർ 11, വെള്ളിയാഴ്ച";
    const d = new Date(`${eventDate}T12:00:00+05:30`);
    if (!Number.isNaN(d.getTime())) {
        const parts = new Intl.DateTimeFormat("en-US", {
            timeZone: "Asia/Kolkata",
            month: "numeric",
            day: "numeric",
            weekday: "short",
        }).formatToParts(d);
        const monthNum = Number(parts.find((p) => p.type === "month")?.value || 12);
        const dayNum = Number(parts.find((p) => p.type === "day")?.value || 11);
        const weekdayKey = parts.find((p) => p.type === "weekday")?.value || "Fri";
        const mlMonth = MALAYALAM_MONTHS[monthNum - 1] || "ഡിസംബർ";
        const mlWeekday = MALAYALAM_WEEKDAYS[weekdayKey] || "";
        dateText = mlWeekday ? `${mlMonth} ${dayNum}, ${mlWeekday}` : `${mlMonth} ${dayNum}`;
    }

    let timeText = "വൈകുന്നേരം 6:00 PM";
    const timeMatch = String(eventTime).match(/^(\d{2}):(\d{2})$/);
    if (timeMatch) {
        const h24 = Number(timeMatch[1]);
        const min = timeMatch[2];
        const ampm = h24 >= 12 ? "PM" : "AM";
        const h12 = h24 % 12 || 12;
        let period = "വൈകുന്നേരം";
        if (h24 < 5) period = "പുലർച്ചെ";
        else if (h24 < 12) period = "രാവിലെ";
        else if (h24 < 16) period = "ഉച്ചയ്ക്ക്";
        else if (h24 < 19) period = "വൈകുന്നേരം";
        else period = "രാത്രി";
        timeText = `${period} ${h12}:${min} ${ampm}`;
    }

    const MALAYALAM_VENUES = {
        morayur: { label: "മൊറയൂർ (Morayur)", spoken: "മൊറയൂരിൽ" },
        kuzhimanna: { label: "കുഴിമണ്ണ (Kuzhimanna)", spoken: "കുഴിമണ്ണയിൽ" },
        puliyakkode: { label: "പുളിയക്കോട് (Puliyakkode)", spoken: "പുളിയക്കോട്" },
        kizhisseri: { label: `കിഴിശ്ശേരി ഗ്രെയ്സ് മാൾ (Grace Mall, Kizhisseri), https://maps.app.goo.gl/kCK3TGR7pBkfH3w36?g_st=awb`, spoken: "കിഴിശ്ശേരി ഗ്രേസ് മാളിൽ" },
        kondotty: { label: "കൊണ്ടോട്ടി (Kondotty)", spoken: "കൊണ്ടോട്ടിയിൽ" },
        karippur: { label: "കരിപ്പൂർ (Karippur)", spoken: "കരിപ്പൂരിൽ" },
        nediyirupp: { label: "നെടിയിരുപ്പ് (Nediyirupp)", spoken: "നെടിയിരുപ്പിൽ" },
        ozhukoor: { label: "ഒഴുകൂർ (Ozhukoor)", spoken: "ഒഴുകൂരിൽ" },
    };

    const venueClean = venueRaw.trim();
    const mappedVenue = MALAYALAM_VENUES[venueClean.toLowerCase()];
    const venueText = mappedVenue ? mappedVenue.label : venueClean;
    const spokenVenue = mappedVenue ? mappedVenue.spoken : `${venueClean}-ൽ`;

    return { dateText, timeText, venueText, spokenVenue };
}

function formatShortEnglishDate(status) {
    const eventDate = status?.eventDate || "2026-12-11";
    const d = new Date(`${eventDate}T12:00:00+05:30`);
    if (Number.isNaN(d.getTime())) return "Dec 11";
    return new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Kolkata",
        month: "short",
        day: "numeric",
    }).format(d);
}

class EventSettingsModel {
    static get() {
        if (!cachedEventRow) {
            const db = getDatabase();
            cachedEventRow =
                db.prepare("SELECT * FROM event_settings WHERE id = 1").get() || {};
        }
        return formatEventStatus(cachedEventRow);
    }

    static clearCache() {
        cachedEventRow = null;
    }

    static update({ eventDate, eventTime, venue }, admin) {
        const db = getDatabase();
        const now = new Date().toISOString();
        const cleanDate = String(eventDate || "").trim();
        const cleanTime = String(eventTime || "").trim();
        const cleanVenue = String(venue || "").trim();

        if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
            throw new Error("Event date must be in YYYY-MM-DD format.");
        }
        if (!/^\d{2}:\d{2}$/.test(cleanTime)) {
            throw new Error("Event time must be in HH:MM (24-hour) format.");
        }
        if (cleanVenue.length < 2) {
            throw new Error("Please enter a valid event venue.");
        }

        const testIso = `${cleanDate}T${cleanTime}:00+05:30`;
        if (!Number.isFinite(Date.parse(testIso))) {
            throw new Error("Invalid event date/time combination.");
        }

        db.prepare(
            `INSERT INTO event_settings (id, event_date, event_time, venue, updated_by, updated_at)
             VALUES (1, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               event_date = excluded.event_date,
               event_time = excluded.event_time,
               venue = excluded.venue,
               updated_by = excluded.updated_by,
               updated_at = excluded.updated_at`
        ).run(
            cleanDate,
            cleanTime,
            cleanVenue,
            admin?.name || "ADMIN",
            now
        );

        this.clearCache();
        return this.get();
    }

    static getSessionEpochs() {
        const current = this.get();
        return {
            userSessionEpoch: current.userSessionEpoch || 1,
            adminSessionEpoch: current.adminSessionEpoch || 1,
        };
    }

    static bumpSessionEpochs({ users = false, admins = false }, admin) {
        const db = getDatabase();
        const now = new Date().toISOString();
        const current = this.get();
        const nextUserEpoch = (current.userSessionEpoch || 1) + (users ? 1 : 0);
        const nextAdminEpoch = (current.adminSessionEpoch || 1) + (admins ? 1 : 0);

        db.prepare(
            `INSERT INTO event_settings (id, event_date, event_time, venue, registration_paused, allow_existing_in_progress, user_session_epoch, admin_session_epoch, updated_by, updated_at)
             VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               user_session_epoch = excluded.user_session_epoch,
               admin_session_epoch = excluded.admin_session_epoch,
               updated_by = excluded.updated_by,
               updated_at = excluded.updated_at`
        ).run(
            current.eventDate,
            current.eventTime,
            current.venue,
            current.registrationPaused ? 1 : 0,
            current.allowExistingInProgress ? 1 : 0,
            nextUserEpoch,
            nextAdminEpoch,
            admin?.name || "SUPER_ADMIN",
            now
        );

        this.clearCache();
        return this.get();
    }

    static verifyPausePassword(password) {
        const expected = process.env.REGISTRATION_PAUSE_PASSWORD || "SHiBiLi 9167";
        return String(password || "") === expected;
    }

    static setRegistrationPause({ paused, allowExistingInProgress }, admin) {
        const db = getDatabase();
        const now = new Date().toISOString();
        const current = this.get();
        const pausedInt = paused ? 1 : 0;
        const allowInt = paused && allowExistingInProgress ? 1 : 0;

        db.prepare(
            `INSERT INTO event_settings (id, event_date, event_time, venue, registration_paused, allow_existing_in_progress, updated_by, updated_at)
             VALUES (1, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               registration_paused = excluded.registration_paused,
               allow_existing_in_progress = excluded.allow_existing_in_progress,
               updated_by = excluded.updated_by,
               updated_at = excluded.updated_at`
        ).run(
            current.eventDate,
            current.eventTime,
            current.venue,
            pausedInt,
            allowInt,
            admin?.name || "SUPER_ADMIN",
            now
        );

        this.clearCache();
        return this.get();
    }

    static formatMalayalamDetails(status) {
        return formatMalayalamDetails(status || this.get());
    }

    static formatShortEnglishDate(status) {
        return formatShortEnglishDate(status || this.get());
    }
}

module.exports = EventSettingsModel;
