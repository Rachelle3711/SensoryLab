import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import AppShell from "../components/AppShell";
import ConfirmDialog from "../components/ConfirmDialog";
import { supabase } from "../lib/supabase";
import { savedTheme, setDarkMode, type Theme } from "../lib/theme";
import {
  announceProfile,
  googlePhoto,
  removeAllAvatarFiles,
  removeAvatar,
  uploadAvatar,
} from "../lib/avatar";
import "./Account.css";
import "./Settings.css";

type Role = "student" | "lecturer" | "company";
type Hedonic = "9-point hedonic" | "7-point hedonic" | "5-point hedonic";
type Defaults = {
  hedonic: Hedonic;
  target_panel: number;
  serving_mode: "balanced" | "same";
  posthoc: "duncan" | "tukey";
  rinse_between: boolean;
  ask_age: boolean;
  ask_sex: boolean;
  consent_text: string;
};
type Profile = {
  full_name: string;
  role: Role;
  institution: string;
  defaults: Defaults;
};
type Status = "idle" | "saving" | "saved" | "error";

const START: Defaults = {
  hedonic: "9-point hedonic",
  target_panel: 60,
  serving_mode: "balanced",
  posthoc: "duncan",
  rinse_between: true,
  ask_age: true,
  ask_sex: true,
  consent_text: "",
};

const ROLES: { value: Role; label: string }[] = [
  { value: "student", label: "Student" },
  { value: "lecturer", label: "Lecturer / researcher" },
  { value: "company", label: "Food company" },
];

const ICONS: Record<string, ReactNode> = {
  scale: <path d="M4 18h16M6 18V9M10 18V6M14 18v-6M18 18v-9" />,
  people: (
    <path d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.5a6.5 6.5 0 0 1 3.5 5.5" />
  ),
  order: <path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4" />,
  water: <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z" />,
  age: <path d="M8 3v3M16 3v3M4 8h16M5 5h14v15H5z" />,
  sex: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 21a7 7 0 0 1 14 0" />,
  note: (
    <path d="M12 9v4M12 17h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
  ),
  stats: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />,
  mail: <path d="M3 6h18v12H3zM3 7l9 6 9-6" />,
  lock: <path d="M6 10V8a6 6 0 1 1 12 0v2M5 10h14v11H5zM12 14v3" />,
  google: (
    <path d="M20.5 12.2c0-.6-.1-1.2-.2-1.7H12v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7M20.5 12.2A8.5 8.5 0 1 1 17.8 5.9L15.4 8.3A5 5 0 1 0 15 15.5" />
  ),
  trash: (
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
  ),
};

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0][0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase();
}

function Icon({ name, tone = "teal" }: { name: string; tone?: string }) {
  return (
    <span className={`se-ico se-ico-${tone}`} aria-hidden="true">
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {ICONS[name]}
      </svg>
    </span>
  );
}

function Chevron({ open = false }: { open?: boolean }) {
  return (
    <svg
      className={`se-chev${open ? " se-chev-open" : ""}`}
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

/** A row that opens in place to change one setting. */
function OpenRow({
  id,
  icon,
  tone,
  label,
  value,
  open,
  onToggle,
  children,
}: {
  id: string;
  icon: string;
  tone?: string;
  label: string;
  value: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <>
      <button
        type="button"
        className="se-row"
        aria-expanded={open}
        aria-controls={`edit-${id}`}
        onClick={onToggle}
      >
        <Icon name={icon} tone={tone} />
        <span className="se-label">{label}</span>
        <span className="se-value">{value}</span>
        <Chevron open={open} />
      </button>
      {open && (
        <div className="se-editor" id={`edit-${id}`}>
          {children}
        </div>
      )}
    </>
  );
}

/** A row with an on/off switch that saves straight away. */
function SwitchRow({
  icon,
  label,
  hint,
  checked,
  onChange,
}: {
  icon: string;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="se-row se-row-switch">
      <Icon name={icon} />
      <span className="se-label">
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        className="se-switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

function Segs<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="ac-segs" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export default function Settings() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState("");
  const [google, setGoogle] = useState(false);
  // profile photo: the one they uploaded, else the one Google gave them, else initials
  const [photo, setPhoto] = useState("");
  const [googleSrc, setGoogleSrc] = useState("");
  const [photoBroken, setPhotoBroken] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const photoInput = useRef<HTMLInputElement>(null);
  const [dark, setDark] = useState(() => savedTheme() === "dark");

  // which row is open (only one at a time; all start closed), and drafts for typed fields
  const [open, setOpen] = useState<string | null>(null);
  const [panelDraft, setPanelDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [editProfile, setEditProfile] = useState(false);
  const [draft, setDraft] = useState({
    full_name: "",
    institution: "",
    role: "student" as Role,
  });
  const [fieldError, setFieldError] = useState("");

  const [status, setStatus] = useState<Status>("idle");
  const [statusText, setStatusText] = useState("");
  const hideTimer = useRef<number | undefined>(undefined);

  const [askDelete, setAskDelete] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const navigate = useNavigate();

  // the side menu has the same switch: stay in step with it
  useEffect(() => {
    const onTheme = (e: Event) =>
      setDark((e as CustomEvent<Theme>).detail === "dark");
    window.addEventListener("sl-theme", onTheme);
    return () => window.removeEventListener("sl-theme", onTheme);
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([
      supabase.auth.getSession(),
      // '*' so this still works before 06_profile_photo.sql adds the photo column
      supabase.from("researchers").select("*").maybeSingle(),
    ]).then(([s, r]) => {
      if (!alive) return;
      const user = s.data.session?.user;
      setEmail(user?.email ?? "");
      setGoogle(user?.app_metadata?.provider === "google");
      setGoogleSrc(googlePhoto(user));
      const row = r.data as
        | (Omit<Profile, "defaults" | "institution"> & {
            institution: string | null;
            defaults?: Partial<Defaults>;
            avatar_url?: string | null;
          })
        | null;
      setPhoto(row?.avatar_url ?? "");
      setProfile({
        full_name: row?.full_name ?? "",
        role: row?.role ?? "student",
        institution: row?.institution ?? "",
        defaults: { ...START, ...(row?.defaults ?? {}) },
      });
    });
    const timer = hideTimer;
    return () => {
      alive = false;
      window.clearTimeout(timer.current);
    };
  }, []);

  if (!profile)
    return (
      <AppShell>
        <p className="ac-muted">Loading settings…</p>
      </AppShell>
    );

  /** Save a change straight away. The screen updates first; if saving fails it goes back. */
  async function persist(next: Profile) {
    if (!profile) return false;
    const before = profile;
    setProfile(next);
    setStatus("saving");
    window.clearTimeout(hideTimer.current);
    const userId =
      (await supabase.auth.getSession()).data.session?.user.id ?? "";
    const { error } = await supabase
      .from("researchers")
      .update({
        full_name: next.full_name,
        role: next.role,
        institution: next.institution || null,
        defaults: next.defaults,
      })
      .eq("id", userId);
    if (error) {
      setProfile(before);
      setStatus("error");
      setStatusText(
        /defaults/i.test(error.message)
          ? "Run the 03_account.sql update in Supabase first."
          : "Couldn’t save. Check your connection and try again.",
      );
      return false;
    }
    if (next.full_name !== before.full_name)
      announceProfile({ full_name: next.full_name });
    setStatus("saved");
    hideTimer.current = window.setTimeout(() => setStatus("idle"), 2200);
    return true;
  }

  async function changePhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // so choosing the same file again still works
    if (!file) return;
    setPhotoBusy(true);
    setPhotoError("");
    setStatus("saving");
    window.clearTimeout(hideTimer.current);
    try {
      const url = await uploadAvatar(file);
      setPhoto(url);
      setPhotoBroken(false);
      setStatus("saved");
      hideTimer.current = window.setTimeout(() => setStatus("idle"), 2200);
    } catch (err) {
      setStatus("idle");
      setPhotoError(err instanceof Error ? err.message : "Couldn’t save your photo. Try again.");
    } finally {
      setPhotoBusy(false);
    }
  }

  async function deletePhoto() {
    setPhotoBusy(true);
    setPhotoError("");
    setStatus("saving");
    try {
      await removeAvatar();
      setPhoto("");
      setPhotoBroken(false);
      setStatus("saved");
      hideTimer.current = window.setTimeout(() => setStatus("idle"), 2200);
    } catch (err) {
      setStatus("idle");
      setPhotoError(err instanceof Error ? err.message : "Couldn’t remove your photo. Try again.");
    } finally {
      setPhotoBusy(false);
    }
  }

  const setD = (patch: Partial<Defaults>) =>
    persist({ ...profile, defaults: { ...profile.defaults, ...patch } });

  function toggle(row: string) {
    setFieldError("");
    if (open === row) return setOpen(null);
    if (row === "panel") setPanelDraft(String(profile!.defaults.target_panel));
    if (row === "note") setNoteDraft(profile!.defaults.consent_text);
    setOpen(row);
  }

  async function savePanel() {
    const n = Math.round(Number(panelDraft));
    if (!(n >= 2 && n <= 2000))
      return setFieldError("Enter a number between 2 and 2000.");
    if (await setD({ target_panel: n })) setOpen(null);
  }

  async function saveNote() {
    if (await setD({ consent_text: noteDraft.trim() })) setOpen(null);
  }

  function startProfileEdit() {
    setDraft({
      full_name: profile!.full_name,
      institution: profile!.institution,
      role: profile!.role,
    });
    setFieldError("");
    setOpen(null);
    setEditProfile(true);
  }

  async function saveProfile() {
    const full_name = draft.full_name.trim();
    if (!full_name) return setFieldError("Your name can’t be empty.");
    const ok = await persist({
      ...profile!,
      full_name,
      institution: draft.institution.trim(),
      role: draft.role,
    });
    if (ok) setEditProfile(false);
  }

  async function deleteAccount() {
    setDeleting(true);
    setDeleteError("");
    await removeAllAvatarFiles(); // the photo goes too
    const { error } = await supabase.rpc("delete_my_account");
    if (error) {
      setDeleting(false);
      return setDeleteError(
        /function|schema/i.test(error.message)
          ? "Run the 03_account.sql update in Supabase first."
          : "Couldn’t delete your account. Check your connection and try again.",
      );
    }
    // the login no longer exists: forget it on this device too
    await supabase.auth.signOut({ scope: "local" });
    navigate("/", { replace: true });
  }

  const d = profile.defaults;
  const shownPhoto = photoBroken ? "" : photo || googleSrc;
  const roleLabel = ROLES.find((r) => r.value === profile.role)?.label ?? "";

  return (
    <AppShell>
      <div className="se-page">
        <h1 className="se-title">Settings</h1>

        {/* ---------- profile banner ---------- */}
        <section className="se-hero" aria-label="Your profile">
          <div className="se-avatar-wrap">
            <span className="se-avatar" aria-hidden="true">
              {shownPhoto ? (
                <img
                  src={shownPhoto}
                  alt=""
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoBroken(true)}
                />
              ) : (
                initials(profile.full_name)
              )}
              {photoBusy && <span className="se-avatar-busy" />}
            </span>
            <button
              type="button"
              className="se-avatar-btn"
              onClick={() => photoInput.current?.click()}
              disabled={photoBusy}
              aria-label={photo ? "Change profile photo" : "Add a profile photo"}
              title={photo ? "Change photo" : "Add photo"}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
            </button>
            <input
              ref={photoInput}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/*"
              hidden
              onChange={changePhoto}
            />
          </div>
          <div className="se-hero-text">
            <strong>{profile.full_name || "Your name"}</strong>
            <span>{email}</span>
            <div className="se-hero-chips">
              {roleLabel && <span className="se-chip">{roleLabel}</span>}
              {profile.institution && (
                <span className="se-chip">{profile.institution}</span>
              )}
            </div>
          </div>
          {!editProfile && (
            <button
              type="button"
              className="btn se-hero-edit"
              onClick={startProfileEdit}
            >
              Edit profile
            </button>
          )}
        </section>

        {photoError && (
          <p className="notice notice-error se-photo-error" role="alert">
            {photoError}
          </p>
        )}

        {editProfile && (
          <section className="se-profile-edit" aria-label="Edit your profile">
            <div className="field">
              <span className="se-field-label">Profile photo</span>
              <div className="se-photo-row">
                <span className="se-photo-preview" aria-hidden="true">
                  {shownPhoto ? (
                    <img src={shownPhoto} alt="" referrerPolicy="no-referrer" />
                  ) : (
                    initials(draft.full_name || profile.full_name)
                  )}
                </span>
                <div className="se-photo-actions">
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => photoInput.current?.click()}
                    disabled={photoBusy}
                  >
                    {photoBusy ? "Saving…" : photo ? "Change photo" : "Upload photo"}
                  </button>
                  {photo && (
                    <button
                      type="button"
                      className="btn btn-ghost se-photo-remove"
                      onClick={deletePhoto}
                      disabled={photoBusy}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <span className="hint">
                {google && !photo
                  ? "You’re using your Google photo. Upload one to use a different photo here."
                  : "JPG or PNG. It’s cropped to a square and shown in your menu."}
              </span>
            </div>
            <div className="field">
              <label htmlFor="full-name">Full name</label>
              <input
                id="full-name"
                autoComplete="name"
                value={draft.full_name}
                onChange={(e) =>
                  setDraft({ ...draft, full_name: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label htmlFor="institution">
                University or company{" "}
                <span className="ac-muted">(optional)</span>
              </label>
              <input
                id="institution"
                autoComplete="organization"
                placeholder="e.g. Federal University of Agriculture, Abeokuta"
                value={draft.institution}
                onChange={(e) =>
                  setDraft({ ...draft, institution: e.target.value })
                }
              />
              <span className="hint">
                Printed at the top of your serving sheets and cup labels.
              </span>
            </div>
            <div className="field">
              <span className="se-field-label">I am a…</span>
              <Segs
                label="Your role"
                value={draft.role}
                options={ROLES}
                onChange={(role) => setDraft({ ...draft, role })}
              />
            </div>
            {fieldError && (
              <p className="notice notice-error" role="alert">
                {fieldError}
              </p>
            )}
            <div className="se-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setEditProfile(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={saveProfile}
                disabled={status === "saving"}
              >
                Save profile
              </button>
            </div>
          </section>
        )}

        {/* ---------- new study defaults ---------- */}
        <h2 className="se-group-title">New study defaults</h2>
        <div className="se-group">
          <OpenRow
            id="hedonic"
            icon="scale"
            label="Hedonic scale"
            value={d.hedonic.replace(" hedonic", "")}
            open={open === "hedonic"}
            onToggle={() => toggle("hedonic")}
          >
            <Segs
              label="Hedonic scale"
              value={d.hedonic}
              options={[
                { value: "9-point hedonic", label: "9-point" },
                { value: "7-point hedonic", label: "7-point" },
                { value: "5-point hedonic", label: "5-point" },
              ]}
              onChange={(hedonic) => setD({ hedonic })}
            />
            <p className="se-hint">
              9-point is the standard for most food studies. 5-point suits
              children.
            </p>
          </OpenRow>

          <OpenRow
            id="panel"
            icon="people"
            label="Consumer panel size"
            value={String(d.target_panel)}
            open={open === "panel"}
            onToggle={() => toggle("panel")}
          >
            <div className="se-inline">
              <label className="sr-only" htmlFor="panel-size">
                Consumer panel size
              </label>
              <input
                id="panel-size"
                className="se-input"
                type="number"
                inputMode="numeric"
                min={2}
                max={2000}
                value={panelDraft}
                onChange={(e) => setPanelDraft(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && savePanel()}
              />
              <button
                type="button"
                className="btn btn-primary se-small-btn"
                onClick={savePanel}
              >
                Save
              </button>
            </div>
            {fieldError && (
              <p className="se-error" role="alert">
                {fieldError}
              </p>
            )}
            <p className="se-hint">
              How many people you plan to recruit. 60 or more is usual for
              consumer tests.
            </p>
          </OpenRow>

          <OpenRow
            id="order"
            icon="order"
            label="Serving order"
            value={d.serving_mode === "balanced" ? "Balanced" : "Same for all"}
            open={open === "order"}
            onToggle={() => toggle("order")}
          >
            <Segs
              label="Serving order"
              value={d.serving_mode}
              options={[
                { value: "balanced", label: "Balanced (Williams)" },
                { value: "same", label: "Same for everyone" },
              ]}
              onChange={(serving_mode) => setD({ serving_mode })}
            />
            <p className="se-hint">
              Balanced gives each panelist a different order, so no sample is
              always tasted first.
            </p>
          </OpenRow>

          <SwitchRow
            icon="water"
            label="Water rinse between samples"
            checked={d.rinse_between}
            onChange={(rinse_between) => setD({ rinse_between })}
          />
        </div>
        <p className="se-group-foot">
          Every new study starts with these. You can still change them in each
          study’s setup.
        </p>

        {/* ---------- panelists ---------- */}
        <h2 className="se-group-title">Panelists</h2>
        <div className="se-group">
          <SwitchRow
            icon="age"
            label="Ask age group"
            checked={d.ask_age}
            onChange={(ask_age) => setD({ ask_age })}
          />
          <SwitchRow
            icon="sex"
            label="Ask sex"
            checked={d.ask_sex}
            onChange={(ask_sex) => setD({ ask_sex })}
          />
          <OpenRow
            id="note"
            icon="note"
            tone="amber"
            label="Allergen note"
            value={d.consent_text || "None"}
            open={open === "note"}
            onToggle={() => toggle("note")}
          >
            <label className="sr-only" htmlFor="allergen-note">
              Allergen note
            </label>
            <textarea
              id="allergen-note"
              className="se-textarea"
              placeholder="e.g. Samples contain wheat, milk and groundnut."
              value={noteDraft}
              onChange={(e) => setNoteDraft(e.target.value)}
            />
            <div className="se-inline se-inline-end">
              <p className="se-hint">
                Shown on the phone before panelists agree to take part.
              </p>
              <button
                type="button"
                className="btn btn-primary se-small-btn"
                onClick={saveNote}
              >
                Save
              </button>
            </div>
          </OpenRow>
        </div>

        {/* ---------- results ---------- */}
        <h2 className="se-group-title">Results</h2>
        <div className="se-group">
          <OpenRow
            id="posthoc"
            icon="stats"
            tone="lilac"
            label="Post-hoc test"
            value={d.posthoc === "tukey" ? "Tukey HSD" : "Duncan"}
            open={open === "posthoc"}
            onToggle={() => toggle("posthoc")}
          >
            <Segs
              label="Post-hoc test"
              value={d.posthoc}
              options={[
                { value: "duncan", label: "Duncan’s multiple range" },
                { value: "tukey", label: "Tukey HSD" },
              ]}
              onChange={(posthoc) => setD({ posthoc })}
            />
            <p className="se-hint">
              Used to find which sample means differ after ANOVA. Tukey is the
              stricter of the two.
            </p>
          </OpenRow>
        </div>

        {/* ---------- account ---------- */}
        <h2 className="se-group-title">Account</h2>
        <div className="se-group">
          <SwitchRow
            icon="moon"
            label="Dark mode"
            hint="This device only. Panelists’ phones stay light."
            checked={dark}
            onChange={setDarkMode}
          />
          <div className="se-row se-row-static">
            <Icon name="mail" />
            <span className="se-label">Email</span>
            <span className="se-value">{email}</span>
          </div>
          {google ? (
            <div className="se-row se-row-static">
              <Icon name="google" />
              <span className="se-label">Signs in with Google</span>
            </div>
          ) : (
            <Link to="/reset-password" className="se-row">
              <Icon name="lock" />
              <span className="se-label">Change password</span>
              <Chevron />
            </Link>
          )}
        </div>

        <div className="se-group se-group-gap">
          <button
            type="button"
            className="se-row se-row-danger"
            onClick={() => {
              setTyped("");
              setDeleteError("");
              setAskDelete(true);
            }}
          >
            <Icon name="trash" tone="red" />
            <span className="se-label">Delete account</span>
            <Chevron />
          </button>
        </div>

        <p
          className={`se-status${status === "error" ? " se-status-error" : ""}`}
          role="status"
        >
          {status === "error" ? (
            statusText
          ) : (
            <>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M5 12.5 10 17l9-10" />
              </svg>
              {status === "saving"
                ? "Saving…"
                : status === "saved"
                  ? "Saved"
                  : "Changes save as you make them"}
            </>
          )}
        </p>
      </div>

      <ConfirmDialog
        open={askDelete}
        title="Delete your account?"
        confirmLabel="Delete my account"
        danger
        busy={deleting}
        confirmDisabled={typed.trim().toUpperCase() !== "DELETE"}
        onConfirm={deleteAccount}
        onCancel={() => setAskDelete(false)}
      >
        <p>
          This deletes <strong>{email}</strong> and everything in it: every
          study, all panelists’ answers, your templates and your trained panel.
          Live studies stop working straight away. Download any results you need
          first. This can’t be undone.
        </p>
        <div className="field">
          <label htmlFor="type-delete-account">Type DELETE to confirm</label>
          <input
            id="type-delete-account"
            autoComplete="off"
            autoCapitalize="characters"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
        {deleteError && (
          <p className="notice notice-error" role="alert">
            {deleteError}
          </p>
        )}
      </ConfirmDialog>
    </AppShell>
  );
}