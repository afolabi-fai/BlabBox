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

let currentUser = null;
let loadedUserId = null;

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
  const shareUrl = new URL("feedback.html", window.location.href);
  shareUrl.searchParams.set("link", typeof link.slug === "string" ? link.slug : "");
  const url = document.createElement("a");
  url.className = "share-url";
  url.href = shareUrl.href;
  url.textContent = `feedback.html?link=${typeof link.slug === "string" ? link.slug : ""}`;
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

function openSharePreview(message, ownerReply) {
  document.querySelector("#share-message").textContent = message;
  document.querySelector("#share-reply").textContent = ownerReply;
  shareModal.showModal();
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
    setMessage(createLinkSuccess, `Your feedback link is ready: feedback.html?link=${slug}`);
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
