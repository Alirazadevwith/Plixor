import { useEffect, useRef, useState } from "react";
import { Camera, Check, Pencil, Trash2 } from "lucide-react";
import api from "../api/api";
import { useApp } from "../hooks/useApp";
import friendlyError from "../lib/errors";
import ErrorNotice from "../components/ErrorNotice";
import { Avatar, Button, Card, FormField, Input } from "../components/ui";

const splitFullName = (fullName = "") => {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || "",
    lastName: parts.slice(1).join(" "),
  };
};

const cropToSquareDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read this image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Could not load this image file."));
      img.onload = () => {
        const size = 320;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        const shortest = Math.min(img.width, img.height);
        const sx = (img.width - shortest) / 2;
        const sy = (img.height - shortest) / 2;
        ctx.drawImage(img, sx, sy, shortest, shortest, 0, 0, size, size);
        resolve(canvas.toDataURL("image/jpeg", 0.88));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });

const Profile = () => {
  const { user, avatarUrl, updateUser, updateAvatar, removeAvatar } = useApp();
  const fileInputRef = useRef(null);
  const firstNameRef = useRef(null);

  const initialParts = splitFullName(user?.full_name || "");
  const [firstName, setFirstName] = useState(initialParts.firstName);
  const [lastName, setLastName] = useState(initialParts.lastName);
  const [email, setEmail] = useState(user?.email || "");
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (isEditing) return;
    const parts = splitFullName(user?.full_name || "");
    setFirstName(parts.firstName);
    setLastName(parts.lastName);
    setEmail(user?.email || "");
  }, [user?.full_name, user?.email, isEditing]);

  const startEditing = () => {
    setError("");
    setSuccess("");
    setFieldErrors({});
    setIsEditing(true);
    window.setTimeout(() => firstNameRef.current?.focus(), 0);
  };

  const cancelEditing = () => {
    const parts = splitFullName(user?.full_name || "");
    setFirstName(parts.firstName);
    setLastName(parts.lastName);
    setEmail(user?.email || "");
    setFieldErrors({});
    setError("");
    setIsEditing(false);
  };

  const handlePhotoSelect = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError("");
    setSuccess("");

    if (!file.type.startsWith("image/")) {
      setError("Choose a PNG, JPG, or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Image must be under 5 MB.");
      return;
    }

    setPhotoBusy(true);
    try {
      const dataUrl = await cropToSquareDataUrl(file);
      const saved = updateAvatar(dataUrl);
      if (!saved) {
        setError("Try a smaller image.");
      } else {
        setSuccess("Profile photo updated.");
      }
    } catch {
      setError("Couldn't read that photo. Try another.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleRemovePhoto = () => {
    setError("");
    removeAvatar();
    setSuccess("Profile photo removed.");
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setError("");
    setSuccess("");

    const nextErrors = {};
    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedFirst) {
      nextErrors.firstName = "Enter your first name.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Enter a valid email address.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      const fullName = [trimmedFirst, trimmedLast].filter(Boolean).join(" ");
      const res = await api.put("/auth/me", {
        full_name: fullName,
        email: trimmedEmail,
      });
      updateUser(res.data);
      setIsEditing(false);
      setSuccess("Profile updated successfully.");
    } catch (err) {
      setError(friendlyError(err, "Couldn't save your profile."));
    } finally {
      setSaving(false);
    }
  };

  const displayName = user?.full_name || [firstName, lastName].filter(Boolean).join(" ") || "User";

  return (
    <div className="w-full max-w-2xl flex flex-col gap-6 animate-fade-in">
      <div>
        <h1
          className="text-2xl sm:text-3xl font-bold text-[var(--color-text)] m-0 tracking-tight"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Your Profile
        </h1>
        <p className="text-sm text-[var(--color-text-muted)] mt-1 mb-0">
          Manage your profile photo and personal account details.
        </p>
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="px-6 py-6 sm:px-8 sm:py-7 border-b border-[var(--color-border)] bg-[var(--color-surface-subtle)] flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="relative inline-block self-start shrink-0">
            <Avatar
              src={avatarUrl}
              name={displayName}
              size="xl"
              className="border-2 border-[var(--color-card)] shadow-[var(--shadow-sm)]"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={photoBusy}
              aria-label="Upload profile photo"
              title="Upload profile photo"
              className="absolute bottom-0 right-0 w-9 h-9 rounded-[var(--radius-full)] bg-[var(--color-card)] border border-[var(--color-border)] shadow-[var(--shadow-sm)] text-[var(--color-text-secondary)] hover:text-[var(--color-primary)] hover:border-[var(--color-primary-border)] inline-flex items-center justify-center cursor-pointer transition-all hover:scale-105 disabled:opacity-60 disabled:cursor-wait"
            >
              <Camera size={16} />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              className="hidden"
            />
          </div>

          <div className="min-w-0 flex-1">
            <h2
              className="text-xl sm:text-2xl font-bold text-[var(--color-text)] m-0 truncate"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {displayName}
            </h2>
            <p className="text-sm text-[var(--color-text-muted)] mt-0.5 mb-0 truncate">
              {user?.email}
            </p>
            {avatarUrl && (
              <button
                type="button"
                onClick={handleRemovePhoto}
                className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-danger)] bg-transparent border-0 p-0 cursor-pointer transition-colors"
              >
                <Trash2 size={13} />
                Remove photo
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleSave} noValidate className="p-6 sm:p-8 flex flex-col gap-5">
          {success && (
            <ErrorNotice
              tone="success"
              message={success}
              compact
              onDismiss={() => setSuccess("")}
            />
          )}

          {error && (
            <ErrorNotice
              message={error}
              compact
              onDismiss={() => setError("")}
            />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <FormField
              label="First name"
              htmlFor="profile-first-name"
              error={fieldErrors.firstName}
            >
              <Input
                id="profile-first-name"
                ref={firstNameRef}
                type="text"
                value={firstName}
                readOnly={!isEditing}
                error={Boolean(fieldErrors.firstName)}
                onChange={(event) => {
                  setFirstName(event.target.value);
                  if (fieldErrors.firstName) {
                    setFieldErrors((prev) => ({ ...prev, firstName: undefined }));
                  }
                }}
                placeholder="First name"
                className={`h-11 rounded-[var(--radius-md)] ${
                  !isEditing
                    ? "bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] cursor-default focus:ring-0 focus:border-[var(--color-border)]"
                    : ""
                }`}
              />
            </FormField>

            <FormField label="Last name (optional)" htmlFor="profile-last-name">
              <Input
                id="profile-last-name"
                type="text"
                value={lastName}
                readOnly={!isEditing}
                onChange={(event) => setLastName(event.target.value)}
                placeholder="Last name"
                className={`h-11 rounded-[var(--radius-md)] ${
                  !isEditing
                    ? "bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] cursor-default focus:ring-0 focus:border-[var(--color-border)]"
                    : ""
                }`}
              />
            </FormField>
          </div>

          <FormField
            label="Email address"
            htmlFor="profile-email"
            error={fieldErrors.email}
          >
            <Input
              id="profile-email"
              type="email"
              value={email}
              readOnly={!isEditing}
              error={Boolean(fieldErrors.email)}
              onChange={(event) => {
                setEmail(event.target.value);
                if (fieldErrors.email) {
                  setFieldErrors((prev) => ({ ...prev, email: undefined }));
                }
              }}
              placeholder="you@institution.edu"
              className={`h-11 rounded-[var(--radius-md)] ${
                !isEditing
                  ? "bg-[var(--color-surface-subtle)] text-[var(--color-text-secondary)] cursor-default focus:ring-0 focus:border-[var(--color-border)]"
                  : ""
              }`}
            />
          </FormField>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            {isEditing ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={cancelEditing}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  {!saving && <Check size={15} />}
                  {saving ? "Saving..." : "Save changes"}
                </Button>
              </>
            ) : (
              <Button type="button" onClick={startEditing} className="px-5">
                <Pencil size={15} />
                Edit
              </Button>
            )}
          </div>
        </form>
      </Card>
    </div>
  );
};

export default Profile;
