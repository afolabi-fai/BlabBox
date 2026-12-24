import { auth, db } from "./firebase.js";
import {
  onAuthStateChanged,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const dashboardLoading = document.querySelector("#dashboard-loading");
const dashboardError = document.querySelector("#dashboard-error");
const dashboardMain = document.querySelector("#dashboard-main");
const userEmail = document.querySelector("#user-email");
const logOutButton = document.querySelector("#log-out");

const createLinkForm = document.querySelector("#create-link-form");
const createLinkButton = document.querySelector("#create-link-button");
const createLinkError = document.querySelector("#create-link-error");
const createLinkSuccess = document.querySelector("#create-link-success");
const linksLoading = document.querySelector("#links-loading");
const linksError = document.querySelector("#links-error");
const linksEmpty = document.querySelector("#links-empty");
const linksList = document.querySelector("#links-list");
const inboxLoading = document.querySelector("#inbox-loading");
const inboxError = document.querySelector("#inbox-error");
const inboxEmpty = document.querySelector("#inbox-empty");
const inboxList = document.querySelector("#inbox-list");
const shareModal = document.querySelector("#share-modal");
const sharePreview = document.querySelector("#share-preview");
const shareMessage = document.querySelector("#share-message");
const shareReply = document.querySelector("#share-reply");
const shareCardStatus = document.querySelector("#share-card-status");
const shareCardButton = document.querySelector("#share-card-button");
const downloadCardButton = document.querySelector("#download-card-button");
const shareThemeButtons = document.querySelectorAll(".share-theme");
const shareCanvas = document.createElement("canvas");
shareCanvas.width = 1080;
shareCanvas.height = 1080;

const shareThemes = {
  clean: {
    background: ["#ffffff", "#f8fafc"],
    text: "#1f2937",
    accent: "#4f46e5",
    muted: "#667085",
    replyBackground: "#f3f4f6",
    border: "#e5e7eb",
  },
  midnight: {
    background: ["#111827", "#374151"],
    text: "#f9fafb",
    accent: "#c4b5fd",
    muted: "#cbd5e1",
    replyBackground: "rgba(255, 255, 255, 0.1)",
    border: "#4b5563",
  },
  purple: {
    background: ["#4c1d95", "#a855f7"],
    text: "#ffffff",
    accent: "#f3e8ff",
    muted: "#f3e8ff",
    replyBackground: "rgba(255, 255, 255, 0.14)",
    border: "#7e22ce",
  },
  sunset: {
    background: ["#9a3412", "#fb923c"],
    text: "#fff7ed",
    accent: "#ffedd5",
    muted: "#ffedd5",
    replyBackground: "rgba(255, 255, 255, 0.14)",
    border: "#c2410c",
  },
  ocean: {
    background: ["#0c4a6e", "#0891b2"],
    text: "#ffffff",
    accent: "#cffafe",
    muted: "#e0f2fe",
    replyBackground: "rgba(255, 255, 255, 0.14)",
    border: "#0e7490",
  },
};

let currentUser = null;
let loadedUserId = null;
let selectedShareTheme = "clean";
let shareCardBlob = null;
let shareCardRenderVersion = 0;

function getErrorMessage(error, fallback) {
  if (error instanceof Error && error.message) {
    return error.message.replace(/^Firebase:\s*/, "");
  }
  return fallback;
}

function setMessage(element, message) {
  element.textContent = message;
  element.classList.toggle("hidden", !message);
}

function sanitizeSlug(value) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function findAvailableSlug(baseSlug, isCustom) {
  for (let suffix = 1; suffix <= 20; suffix += 1) {
    const slug = suffix === 1 ? baseSlug : `${baseSlug}-${suffix}`;
    const matchingLinks = query(
      collection(db, "links"),
      where("slug", "==", slug),
      limit(1),
    );
    const snapshot = await getDocs(matchingLinks);

    if (snapshot.empty) {
      return slug;
    }

    if (isCustom) {
      throw new Error("That slug is already in use. Choose a different one.");
    }
  }

  throw new Error("A unique slug could not be generated. Try a more specific title.");
}

function formatTimestamp(timestamp) {
  let date;
  if (timestamp instanceof Date) {
    date = timestamp;
  } else if (timestamp && typeof timestamp.toDate === "function") {
    date = timestamp.toDate();
  } else {
    return "Just now";
  }

  if (Number.isNaN(date.getTime())) {
    return "Just now";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function createTextElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) {
    element.className = className;
  }
  element.textContent = text;
  return element;
}

async function loadLinks() {
  linksLoading.classList.remove("hidden");
  linksError.classList.add("hidden");
  linksEmpty.classList.add("hidden");

  try {
    const linksQuery = query(
      collection(db, "links"),
      where("ownerId", "==", currentUser.uid),
      orderBy("createdAt", "desc"),
    );
    const snapshot = await getDocs(linksQuery);
    linksList.replaceChildren();

    if (snapshot.empty) {
      linksEmpty.classList.remove("hidden");
      return;
    }

    snapshot.docs.forEach((linkDocument) => {
      const link = linkDocument.data();
      linksList.append(createLinkCard(linkDocument.id, link));
    });
  } catch (error) {
    setMessage(linksError, getErrorMessage(error, "Your links could not be loaded."));
  } finally {
    linksLoading.classList.add("hidden");
  }
}

function createLinkCard(linkId, link) {
  const article = document.createElement("article");
  article.className = "dashboard-link-item";

  const title = createTextElement(
    "h3",
    "dashboard-link-title",
    typeof link.title === "string" ? link.title : "Untitled link",
  );
  const slug = typeof link.slug === "string" ? link.slug : "";
  const shareUrl = new URL(`/${slug}`, window.location.origin);
  const url = document.createElement("a");
  url.className = "share-url";
  url.href = shareUrl.href;
  url.textContent = shareUrl.href;
  url.target = "_blank";
  url.rel = "noopener";
  url.setAttribute("aria-label", `Open feedback link for ${title.textContent}`);

  const actions = document.createElement("div");
  actions.className = "link-actions";
  const copyButton = createTextElement("button", "btn btn-secondary", "Copy Link");
  copyButton.type = "button";
  const deleteButton = createTextElement("button", "btn btn-secondary", "Delete");
  deleteButton.type = "button";
  const feedback = document.createElement("p");
  feedback.className = "status-msg hidden";
  feedback.setAttribute("role", "status");
  feedback.setAttribute("aria-live", "polite");

  copyButton.addEventListener("click", async () => {
    copyButton.disabled = true;
    try {
      if (!navigator.clipboard) {
        throw new Error("Copying is not available here. Select and copy the link above.");
      }
      await navigator.clipboard.writeText(shareUrl.href);
      feedback.className = "success-msg";
      feedback.textContent = "Link copied.";
    } catch (error) {
      feedback.className = "error-msg";
      feedback.textContent = getErrorMessage(error, "The link could not be copied.");
    } finally {
      copyButton.disabled = false;
    }
  });

  deleteButton.addEventListener("click", async () => {
    if (!window.confirm(`Delete “${title.textContent}”?`)) {
      return;
    }

    deleteButton.disabled = true;
    deleteButton.textContent = "Deleting…";
    try {
      await deleteDoc(doc(db, "links", linkId));
      await loadLinks();
    } catch (error) {
      setMessage(linksError, getErrorMessage(error, "This link could not be deleted."));
      deleteButton.disabled = false;
      deleteButton.textContent = "Delete";
    }
  });

  actions.append(copyButton, deleteButton);
  article.append(title, url, actions, feedback);
  return article;
}

async function loadMessageReplies(messageId) {
  const repliesQuery = query(
    collection(db, "messages", messageId, "replies"),
    orderBy("createdAt", "desc"),
    limit(25),
  );
  const snapshot = await getDocs(repliesQuery);
  return snapshot.docs.map((replyDocument) => replyDocument.data()).reverse();
}

function createReplyItem(reply) {
  const item = document.createElement("li");
  item.className = `reply-item${reply.senderType === "owner" ? " reply-item--owner" : ""}`;
  const label = createTextElement(
    "span",
    "reply-label",
    reply.senderType === "owner" ? "You" : "Sender",
  );
  const text = createTextElement(
    "p",
    "reply-text",
    typeof reply.text === "string" ? reply.text : "",
  );
  item.append(label, text);
  return item;
}

function renderReplyList(list, replies) {
  list.replaceChildren();
  replies.forEach((reply) => list.append(createReplyItem(reply)));
}

function setShareCardStatus(message, isError = false) {
  shareCardStatus.textContent = message;
  shareCardStatus.className = isError ? "error-msg" : "status-msg";
  shareCardStatus.classList.toggle("hidden", !message);
}

function setShareActionsDisabled(disabled) {
  shareCardButton.disabled = disabled;
  downloadCardButton.disabled = disabled;
}

function drawRoundedRect(context, x, y, width, height, radius) {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

function wrapCanvasText(context, text, maxWidth) {
  const lines = [];
  const paragraphs = String(text).split(/\r?\n/);

  paragraphs.forEach((paragraph) => {
    let line = "";
    const words = paragraph.split(/\s+/).filter(Boolean);

    words.forEach((word) => {
      const combined = line ? `${line} ${word}` : word;
      if (context.measureText(combined).width <= maxWidth) {
        line = combined;
        return;
      }

      if (line) {
        lines.push(line);
        line = "";
      }

      let segment = "";
      const segments = [];
      Array.from(word).forEach((character) => {
        if (segment && context.measureText(segment + character).width > maxWidth) {
          segments.push(segment);
          segment = "";
        }
        segment += character;
      });

      if (segments.length) {
        lines.push(...segments);
        line = segment;
      } else {
        line = segment;
      }
    });

    lines.push(line);
  });

  return lines;
}

function drawCanvasText(context, text, x, y, maxWidth, maxHeight, color, initialSize) {
  let fontSize = initialSize;
  let lineHeight = fontSize * 1.35;
  let lines = [];

  for (; fontSize >= 30; fontSize -= 2) {
    context.font = `500 ${fontSize}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    lines = wrapCanvasText(context, text, maxWidth);
    lineHeight = fontSize * 1.35;
    if (lines.length * lineHeight <= maxHeight) {
      break;
    }
  }

  const maxLines = Math.max(1, Math.floor(maxHeight / lineHeight));
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let lastLine = Array.from(lines[maxLines - 1]);
    while (
      lastLine.length &&
      context.measureText(`${lastLine.join("")}…`).width > maxWidth
    ) {
      lastLine.pop();
    }
    lines[maxLines - 1] = `${lastLine.join("").trimEnd()}…`;
  }

  context.fillStyle = color;
  lines.forEach((line, index) => {
    context.fillText(line, x, y + index * lineHeight, maxWidth);
  });
}

function renderShareCardCanvas() {
  const context = shareCanvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas rendering is not available in this browser.");
  }

  const theme = shareThemes[selectedShareTheme];
  const hasReply = !shareReply.classList.contains("hidden") && shareReply.textContent.trim();
  const gradient = context.createLinearGradient(36, 36, 1044, 1044);
  gradient.addColorStop(0, theme.background[0]);
  gradient.addColorStop(1, theme.background[1]);

  context.clearRect(0, 0, shareCanvas.width, shareCanvas.height);
  context.save();
  context.shadowColor = "rgba(15, 23, 42, 0.18)";
  context.shadowBlur = 28;
  context.shadowOffsetY = 12;
  drawRoundedRect(context, 28, 28, 1024, 1024, 52);
  context.fillStyle = gradient;
  context.fill();
  context.restore();

  drawRoundedRect(context, 28, 28, 1024, 1024, 52);
  context.strokeStyle = theme.border;
  context.lineWidth = 2;
  context.stroke();
  context.textBaseline = "top";
  context.textAlign = "left";
  context.fillStyle = theme.accent;
  context.font = '700 32px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  context.fillText("BLABBOX FEEDBACK", 96, 116);

  context.font = '700 26px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  context.fillStyle = theme.accent;
  context.fillText("MESSAGE", 96, 220);
  drawCanvasText(
    context,
    shareMessage.textContent,
    96,
    270,
    888,
    hasReply ? 235 : 570,
    theme.text,
    hasReply ? 50 : 58,
  );

  if (hasReply) {
    context.beginPath();
    context.moveTo(96, 555);
    context.lineTo(984, 555);
    context.strokeStyle = theme.border;
    context.lineWidth = 2;
    context.stroke();

    context.fillStyle = theme.accent;
    context.font = '700 26px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    context.fillText("OWNER REPLY", 96, 585);
    drawRoundedRect(context, 80, 630, 920, 238, 28);
    context.fillStyle = theme.replyBackground;
    context.fill();
    drawCanvasText(
      context,
      shareReply.textContent,
      120,
      668,
      840,
      164,
      theme.text,
      46,
    );
  }

  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = theme.muted;
  context.font = '600 26px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  context.fillText("Sent via BlabBox", 540, 944);
}

function refreshShareCardImage() {
  const renderVersion = ++shareCardRenderVersion;
  shareCardBlob = null;
  setShareActionsDisabled(true);
  setShareCardStatus("Preparing your card…");

  try {
    renderShareCardCanvas();
    shareCanvas.toBlob((blob) => {
      if (renderVersion !== shareCardRenderVersion) {
        return;
      }
      if (!blob) {
        setShareCardStatus("The PNG image could not be created.", true);
        return;
      }

      shareCardBlob = blob;
      setShareActionsDisabled(false);
      setShareCardStatus("");
    }, "image/png");
  } catch (error) {
    if (renderVersion === shareCardRenderVersion) {
      setShareCardStatus(getErrorMessage(error, "The PNG image could not be created."), true);
    }
  }
}

function applyShareTheme(themeName) {
  const theme = shareThemes[themeName];
  if (!theme) {
    throw new Error("This share card theme is unavailable.");
  }

  selectedShareTheme = themeName;
  sharePreview.style.background = `linear-gradient(135deg, ${theme.background.join(", ")})`;
  sharePreview.style.color = theme.text;
  sharePreview.style.setProperty("--share-accent", theme.accent);
  sharePreview.style.setProperty("--share-muted", theme.muted);
  sharePreview.style.setProperty("--share-reply-bg", theme.replyBackground);
  sharePreview.style.setProperty("--share-border", theme.border);
  shareThemeButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.theme === themeName));
  });
  refreshShareCardImage();
}

function openSharePreview(message, ownerReply) {
  shareMessage.textContent = message;
  shareReply.textContent = ownerReply;
  shareReply.classList.toggle("hidden", !ownerReply.trim());
  shareModal.showModal();
  applyShareTheme(selectedShareTheme);
}

function createInboxCard(messageDocument, initialReplies) {
  const message = messageDocument.data();
  const replies = [...initialReplies];
  const article = document.createElement("article");
  article.className = "card message-card";

  const header = document.createElement("div");
  header.className = "message-header";
  const senderName =
    typeof message.senderName === "string" && message.senderName.trim()
      ? message.senderName
      : "Anonymous";
  header.append(createTextElement("span", "message-sender", senderName));

  const metadata = document.createElement("div");
  metadata.className = "message-header";
  const moodTag = ["Praise", "Suggestion", "Critique"].includes(message.moodTag)
    ? createTextElement("span", "mood-badge", message.moodTag)
    : null;
  const time = document.createElement("time");
  time.className = "message-time";
  time.textContent = formatTimestamp(message.createdAt);
  if (message.createdAt && typeof message.createdAt.toDate === "function") {
    time.dateTime = message.createdAt.toDate().toISOString();
  }
  if (moodTag) {
    metadata.append(moodTag);
  }
  metadata.append(time);
  header.append(metadata);

  const messageText = createTextElement(
    "p",
    "message-text",
    typeof message.text === "string" ? message.text : "",
  );

  const replyThread = document.createElement("section");
  replyThread.className = "reply-thread";
  replyThread.append(createTextElement("h3", "", "Private reply thread"));
  const replyList = document.createElement("ol");
  replyList.className = "reply-list";
  renderReplyList(replyList, replies);
  const noReplies = createTextElement("p", "empty-state", "No replies in this thread yet.");
  noReplies.classList.toggle("hidden", replies.length > 0);
  replyThread.append(noReplies, replyList);

  const replyForm = document.createElement("form");
  const replyGroup = document.createElement("div");
  replyGroup.className = "form-group";
  const replyInput = document.createElement("textarea");
  replyInput.name = "text";
  replyInput.rows = 3;
  replyInput.placeholder = "Write a private reply…";
  replyInput.required = true;
  const replyLabel = document.createElement("label");
  replyLabel.textContent = "Reply privately";
  replyLabel.append(replyInput);
  replyGroup.append(replyLabel);
  const replyError = document.createElement("p");
  replyError.className = "error-msg hidden";
  replyError.setAttribute("role", "alert");
  const replySuccess = document.createElement("p");
  replySuccess.className = "success-msg hidden";
  replySuccess.setAttribute("role", "status");
  const replyButton = createTextElement("button", "btn", "Send Reply");
  replyButton.type = "submit";
  replyForm.append(replyGroup, replyError, replySuccess, replyButton);

  let latestOwnerReply = [...replies]
    .reverse()
    .find((reply) => reply.senderType === "owner");
  const actions = document.createElement("div");
  actions.className = "message-actions";
  const shareButton = createTextElement("button", "btn btn-secondary", "Share Card");
  shareButton.type = "button";
  shareButton.disabled = !latestOwnerReply;
  shareButton.title = latestOwnerReply ? "Preview this message and your reply" : "Send a reply before sharing";
  shareButton.addEventListener("click", () => {
    if (latestOwnerReply) {
      openSharePreview(
        typeof message.text === "string" ? message.text : "",
        typeof latestOwnerReply.text === "string" ? latestOwnerReply.text : "",
      );
    }
  });
  actions.append(shareButton);

  replyForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setMessage(replyError, "");
    setMessage(replySuccess, "");
    const text = replyInput.value.trim();
    if (!text) {
      setMessage(replyError, "Enter a reply before sending.");
      replyInput.focus();
      return;
    }

    replyButton.disabled = true;
    replyButton.textContent = "Sending…";
    try {
      await addDoc(collection(db, "messages", messageDocument.id, "replies"), {
        senderType: "owner",
        text,
        createdAt: serverTimestamp(),
      });

      // Add the sent reply locally so the thread updates without another read.
      latestOwnerReply = { senderType: "owner", text, createdAt: new Date() };
      replies.push(latestOwnerReply);
      renderReplyList(replyList, replies);
      noReplies.classList.add("hidden");
      shareButton.disabled = false;
      shareButton.title = "Preview this message and your reply";
      replyInput.value = "";
      setMessage(replySuccess, "Reply sent privately.");
    } catch (error) {
      setMessage(replyError, getErrorMessage(error, "Your reply could not be sent."));
    } finally {
      replyButton.disabled = false;
      replyButton.textContent = "Send Reply";
    }
  });

  article.append(header, messageText, replyThread, replyForm, actions);
  return article;
}

async function loadInbox() {
  inboxLoading.classList.remove("hidden");
  inboxError.classList.add("hidden");
  inboxEmpty.classList.add("hidden");

  try {
    // Restrict the inbox query to the 25 newest messages to keep reads bounded.
    const inboxQuery = query(
      collection(db, "messages"),
      where("ownerId", "==", currentUser.uid),
      orderBy("createdAt", "desc"),
      limit(25),
    );
    const snapshot = await getDocs(inboxQuery);
    inboxList.replaceChildren();

    if (snapshot.empty) {
      inboxEmpty.classList.remove("hidden");
      return;
    }

    const messagesAndReplies = await Promise.all(
      snapshot.docs.map(async (messageDocument) => ({
        messageDocument,
        replies: await loadMessageReplies(messageDocument.id),
      })),
    );
    messagesAndReplies.forEach(({ messageDocument, replies }) => {
      inboxList.append(createInboxCard(messageDocument, replies));
    });
  } catch (error) {
    setMessage(inboxError, getErrorMessage(error, "Your inbox could not be loaded."));
  } finally {
    inboxLoading.classList.add("hidden");
  }
}

createLinkForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setMessage(createLinkError, "");
  setMessage(createLinkSuccess, "");

  const title = document.querySelector("#link-title").value.trim();
  const prompt = document.querySelector("#link-prompt").value.trim();
  const customSlug = document.querySelector("#link-slug").value.trim();
  if (!title || !prompt) {
    setMessage(createLinkError, "Enter both a title and a prompt.");
    return;
  }

  const baseSlug = sanitizeSlug(customSlug || title);
  if (!baseSlug) {
    setMessage(createLinkError, "Use a title or custom slug with letters or numbers.");
    return;
  }

  createLinkButton.disabled = true;
  createLinkButton.textContent = "Creating…";
  try {
    const slug = await findAvailableSlug(baseSlug, Boolean(customSlug));
    await addDoc(collection(db, "links"), {
      ownerId: currentUser.uid,
      title,
      prompt,
      slug,
      createdAt: serverTimestamp(),
    });

    createLinkForm.reset();
    setMessage(createLinkSuccess, `Your feedback link is ready: ${window.location.origin}/${slug}`);
    await loadLinks();
  } catch (error) {
    setMessage(createLinkError, getErrorMessage(error, "Your feedback link could not be created."));
  } finally {
    createLinkButton.disabled = false;
    createLinkButton.textContent = "Create Link";
  }
});

logOutButton.addEventListener("click", async () => {
  dashboardError.classList.add("hidden");
  logOutButton.disabled = true;
  logOutButton.textContent = "Logging out…";
  try {
    await signOut(auth);
  } catch (error) {
    setMessage(dashboardError, getErrorMessage(error, "You could not be logged out."));
    logOutButton.disabled = false;
    logOutButton.textContent = "Log Out";
  }
});

document.querySelector("#close-share-modal").addEventListener("click", () => {
  shareModal.close();
});

shareThemeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    applyShareTheme(button.dataset.theme);
  });
});

function downloadShareCard(blob) {
  const imageUrl = URL.createObjectURL(blob);
  const downloadLink = document.createElement("a");
  downloadLink.href = imageUrl;
  downloadLink.download = "blabbox-card.png";
  document.body.append(downloadLink);
  downloadLink.click();
  downloadLink.remove();
  window.setTimeout(() => URL.revokeObjectURL(imageUrl), 1000);
}

downloadCardButton.addEventListener("click", () => {
  if (!shareCardBlob) {
    return;
  }

  try {
    downloadShareCard(shareCardBlob);
    setShareCardStatus("PNG download started.");
  } catch (error) {
    setShareCardStatus(getErrorMessage(error, "The PNG could not be downloaded."), true);
  }
});

shareCardButton.addEventListener("click", async () => {
  const blob = shareCardBlob;
  if (!blob) {
    return;
  }

  setShareActionsDisabled(true);
  setShareCardStatus("");
  try {
    if (
      typeof navigator.share !== "function" ||
      typeof navigator.canShare !== "function" ||
      typeof File !== "function"
    ) {
      downloadShareCard(blob);
      setShareCardStatus("File sharing is not supported here. The PNG was downloaded instead.");
      return;
    }

    const file = new File([blob], "blabbox-card.png", { type: "image/png" });
    const shareData = { files: [file], title: "BlabBox feedback" };
    if (!navigator.canShare({ files: [file] })) {
      downloadShareCard(blob);
      setShareCardStatus("File sharing is not supported here. The PNG was downloaded instead.");
      return;
    }

    await navigator.share(shareData);
    setShareCardStatus("Card shared.");
  } catch (error) {
    if (error && error.name === "AbortError") {
      setShareCardStatus("");
      return;
    }
    setShareCardStatus(getErrorMessage(error, "The card could not be shared."), true);
  } finally {
    setShareActionsDisabled(!shareCardBlob);
  }
});

onAuthStateChanged(
  auth,
  (user) => {
    if (!user) {
      window.location.replace("index.html");
      return;
    }

    if (loadedUserId === user.uid) {
      return;
    }
    loadedUserId = user.uid;
    currentUser = user;
    userEmail.textContent = user.email || "Signed in";
    dashboardLoading.classList.add("hidden");
    dashboardError.classList.add("hidden");
    dashboardMain.classList.remove("hidden");
    loadLinks();
    loadInbox();
  },
  (error) => {
    dashboardLoading.classList.add("hidden");
    setMessage(dashboardError, getErrorMessage(error, "Your account could not be checked."));
  },
);
