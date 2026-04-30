import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  fetchSignInMethodsForEmail,
  linkWithCredential,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db, createGoogleProvider } from "../../core/firebase.js";
import { getRouteByRoleAndStatus, isValidRole, resolvePreferredRole, setActiveRole } from "./role-session.js";
import { onLanguageChange, t } from "../i18n/language.js";

function getFriendlyErrorMessage(error) {
  const code = error?.code || "unknown";

  if (code === "auth/unauthorized-domain") {
    return t("auth.error.unauthorizedDomain");
  }

  if (code === "auth/operation-not-allowed") {
    return t("auth.error.operationNotAllowed");
  }

  if (code === "auth/popup-blocked") {
    return t("auth.error.popupBlocked");
  }

  if (code === "auth/invalid-email") {
    return t("auth.error.invalidEmail");
  }

  if (code === "auth/invalid-credential" || code === "auth/wrong-password") {
    return t("auth.error.invalidCredentials");
  }

  if (code === "auth/user-not-found") {
    return t("auth.error.userNotFound");
  }

  if (code === "auth/email-already-in-use") {
    return t("auth.error.emailInUse");
  }

  if (code === "auth/weak-password") {
    return t("auth.error.weakPassword");
  }

  if (code === "auth/too-many-requests") {
    return t("auth.error.tooManyRequests");
  }

  if (code === "auth/popup-closed-by-user") {
    return t("auth.error.popupClosedByUser");
  }

  if (code === "auth/provider-already-linked") {
    return t("auth.error.providerAlreadyLinked");
  }

  if (code === "auth/email-mismatch-for-linking") {
    return t("auth.error.emailMismatchForLinking");
  }

  if (code === "permission-denied") {
    return t("auth.error.permissionDenied");
  }

  if (code === "failed-precondition") {
    return t("auth.error.failedPrecondition");
  }

  return t("auth.error.unknown", { code });
}

async function getProfileByRole(uid, role) {
  const collectionName = role === "student" ? "student_profiles" : "club_profiles";
  const profileRef = doc(db, collectionName, uid);
  const profileSnap = await getDoc(profileRef);

  if (!profileSnap.exists()) {
    return { exists: false, onboardingCompleted: false };
  }

  const profileData = profileSnap.data();
  return {
    exists: true,
    onboardingCompleted: profileData.onboardingCompleted === true,
    data: profileData
  };
}

async function upsertBaseUser(user, role) {
  const userRef = doc(db, "users", user.uid);
  const userSnap = await getDoc(userRef);

  const existingUserData = userSnap.exists() ? userSnap.data() : {};
  const existingRoles = existingUserData?.roles && typeof existingUserData.roles === "object"
    ? existingUserData.roles
    : {};

  const payload = {
    uid: user.uid,
    email: user.email || "",
    displayName: user.displayName || "",
    photoURL: user.photoURL || "",
    role,
    lastRole: role,
    roles: {
      ...existingRoles,
      [role]: true
    },
    lastLoginAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  if (!userSnap.exists()) {
    payload.createdAt = serverTimestamp();
    payload.onboardingCompleted = false;
  }

  await setDoc(userRef, payload, { merge: true });

  const profileCollection = role === "student" ? "student_profiles" : "club_profiles";
  const profileRef = doc(db, profileCollection, user.uid);
  const profileSnap = await getDoc(profileRef);

  if (!profileSnap.exists()) {
    await setDoc(profileRef, {
      uid: user.uid,
      email: user.email || "",
      role,
      onboardingCompleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  }
}

async function redirectIfOnboarded(user, preferredRole = null) {
  const userRef = doc(db, "users", user.uid);
  const userSnap = await getDoc(userRef);

  if (!userSnap.exists()) return false;

  const userData = userSnap.data();
  const resolvedRole = isValidRole(preferredRole)
    ? preferredRole
    : resolvePreferredRole(user.uid, userData);

  if (!isValidRole(resolvedRole)) return false;

  const profile = await getProfileByRole(user.uid, resolvedRole);
  if (!profile.onboardingCompleted) return false;

  setActiveRole(user.uid, resolvedRole);
  window.location.href = getRouteByRoleAndStatus(resolvedRole, true);
  return true;
}

function setupLoginModal() {
  const modal = document.getElementById("loginModal");
  const closeBtn = document.getElementById("closeLogin");
  const googleBtn = document.getElementById("googleLogin");
  const emailAuthForm = document.getElementById("emailAuthForm");
  const emailInput = document.getElementById("emailAuthInput");
  const passwordInput = document.getElementById("passwordAuthInput");
  const emailLoginButton = document.getElementById("emailLoginButton");
  const emailRegisterButton = document.getElementById("emailRegisterButton");
  const roleHint = document.getElementById("roleHint");
  const authFeedback = document.getElementById("authFeedback");

  const openButtons = [
    document.getElementById("openLogin"),
    document.getElementById("openLogin2"),
    document.getElementById("openLogin3")
  ].filter(Boolean);

  if (
    !modal
    || !googleBtn
    || !emailAuthForm
    || !emailInput
    || !passwordInput
    || !emailLoginButton
    || !emailRegisterButton
    || !roleHint
    || !authFeedback
  ) return;

  let selectedRole = "";
  let pendingRole = "";

  onAuthStateChanged(auth, async (user) => {
    if (!user) return;

    try {
      await redirectIfOnboarded(user, pendingRole);
    } catch (error) {
      console.error("Session redirect error:", error);
    }
  });

  const roleButtons = Array.from(document.querySelectorAll(".role-option"));

  function updateRoleHint() {
    if (!selectedRole) {
      roleHint.textContent = t("auth.roleHint.default");
      return;
    }

    roleHint.textContent = selectedRole === "student"
      ? t("auth.roleHint.student")
      : t("auth.roleHint.club");
  }

  function setSelectedRole(role) {
    selectedRole = role;

    roleButtons.forEach((button) => {
      const isActive = button.dataset.role === role;
      button.classList.toggle("active", isActive);
      button.setAttribute("aria-pressed", String(isActive));
    });

    updateRoleHint();
  }

  function setFeedback(message, isError = false) {
    authFeedback.hidden = !message;
    authFeedback.textContent = message;
    authFeedback.classList.toggle("error", isError);
    authFeedback.classList.toggle("success", !isError && Boolean(message));
  }

  function setLoadingState(isLoading) {
    googleBtn.disabled = isLoading;
    emailLoginButton.disabled = isLoading;
    emailRegisterButton.disabled = isLoading;
  }

  function ensureRoleSelected() {
    if (selectedRole) return true;
    setFeedback(t("auth.feedback.selectRoleFirst"), true);
    return false;
  }

  function getManualCredentials() {
    return {
      email: emailInput.value.trim(),
      password: passwordInput.value
    };
  }

  async function completeAuth(user, role) {
    setActiveRole(user.uid, role);
    await upsertBaseUser(user, role);

    const profile = await getProfileByRole(user.uid, role);
    window.location.href = getRouteByRoleAndStatus(role, profile.onboardingCompleted);
  }

  async function tryLinkPasswordToGoogleAccount(email, password) {
    setFeedback(t("auth.feedback.completeGoogleForLink"));

    const provider = createGoogleProvider();
    const googleResult = await signInWithPopup(auth, provider);
    const googleUser = googleResult.user;

    const normalizedGoogleEmail = String(googleUser?.email || "").toLowerCase();
    const normalizedTargetEmail = String(email || "").toLowerCase();

    if (!normalizedGoogleEmail || normalizedGoogleEmail !== normalizedTargetEmail) {
      const mismatchError = new Error("Email mismatch for password linking.");
      mismatchError.code = "auth/email-mismatch-for-linking";
      throw mismatchError;
    }

    const credential = EmailAuthProvider.credential(email, password);

    try {
      await linkWithCredential(googleUser, credential);
    } catch (error) {
      if (error?.code !== "auth/provider-already-linked") {
        throw error;
      }
    }

    await completeAuth(googleUser, selectedRole);
  }

  async function handleEmailAuth(mode = "login") {
    if (!ensureRoleSelected()) return;

    const { email, password } = getManualCredentials();
    if (!email || !password) {
      setFeedback(t("auth.feedback.fillEmailPassword"), true);
      return;
    }

    pendingRole = selectedRole;
    setLoadingState(true);
    setFeedback(mode === "register" ? t("auth.feedback.creatingAccount") : t("auth.feedback.signingIn"));

    try {
      const result = mode === "register"
        ? await createUserWithEmailAndPassword(auth, email, password)
        : await signInWithEmailAndPassword(auth, email, password);

      await completeAuth(result.user, selectedRole);
    } catch (error) {
      if (mode === "register" && error?.code === "auth/email-already-in-use") {
        try {
          const methods = await fetchSignInMethodsForEmail(auth, email);
          const hasPasswordMethod = methods.includes("password");
          const hasGoogleMethod = methods.includes("google.com");

          if (hasPasswordMethod) {
            setFeedback(t("auth.feedback.accountExistsUseLogin"), true);
            return;
          }

          if (hasGoogleMethod || methods.length === 0) {
            await tryLinkPasswordToGoogleAccount(email, password);
            return;
          }
        } catch (methodError) {
          setFeedback(getFriendlyErrorMessage(methodError), true);
          console.error("Sign-in methods lookup error:", methodError);
          return;
        }

        setFeedback(t("auth.feedback.accountExistsUseLogin"), true);
        return;
      }

      setFeedback(getFriendlyErrorMessage(error), true);
      console.error("Email auth error:", error);
    } finally {
      pendingRole = "";
      setLoadingState(false);
    }
  }

  function openModal() {
    modal.style.display = "flex";
    modal.setAttribute("aria-hidden", "false");
    updateRoleHint();
    setFeedback("");
  }

  function closeModal() {
    modal.style.display = "none";
    modal.setAttribute("aria-hidden", "true");
    setFeedback("");
  }

  openButtons.forEach((button) => {
    button.addEventListener("click", openModal);
  });

  if (closeBtn) {
    closeBtn.addEventListener("click", closeModal);
  }

  modal.addEventListener("click", (event) => {
    if (event.target === modal) closeModal();
  });

  roleButtons.forEach((button) => {
    button.addEventListener("click", () => {
      setSelectedRole(button.dataset.role || "");
    });
  });

  onLanguageChange(() => {
    updateRoleHint();
  });

  googleBtn.addEventListener("click", async () => {
    if (!ensureRoleSelected()) return;

    setLoadingState(true);
    setFeedback(t("auth.feedback.signingIn"));

    const provider = createGoogleProvider();
    pendingRole = selectedRole;

    try {
      const result = await signInWithPopup(auth, provider);
      await completeAuth(result.user, selectedRole);
    } catch (error) {
      if (error?.code === "auth/popup-blocked") {
        await signInWithRedirect(auth, provider);
        return;
      }

      setFeedback(getFriendlyErrorMessage(error), true);
      console.error("Auth error:", error);
    } finally {
      pendingRole = "";
      setLoadingState(false);
    }
  });

  emailAuthForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await handleEmailAuth("login");
  });

  emailRegisterButton.addEventListener("click", async () => {
    await handleEmailAuth("register");
  });
}

export { setupLoginModal };
