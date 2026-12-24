import { db } from "./firebase.js";
import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const loadingState = document.querySelector("#loading-state");
const pageError = document.querySelector("#page-error");
const submitSection = document.querySelector("#submit-section");
const confirmationSection = document.querySelector("#confirmation-section");
const threadSection = document.querySelector("#thread-section");
const feedbackForm = document.querySelector("#feedback-form");
const feedbackText = document.querySelector("#feedback-text");
const moodTag = document.querySelector("#mood-tag");
const showNameCheckbox = document.querySelector("#show-name");
const nameGroup = document.querySelector("#name-group");
const senderNameInput = document.querySelector("#sender-name");
const sendFeedbackButton = document.querySelector("#send-feedback");
const lastReplyLink = document.querySelector("#last-reply-link");
const senderReplyForm = document.querySelector("#sender-reply-form");
const senderReplyInput = document.querySelector("#sender-reply");
const sendReplyButton = document.querySelector("#send-reply");
const replyList = document.querySelector("#reply-list");
const noRepliesMessage = document.querySelector("#no-replies");

let activeLink = null;
let activeMessage = null;

function replyTokenStorageKey(slug) {
  return `blabbox:last-reply:${slug}`;
}

function replyUrl(token) {
  const url = new URL("/feedback", window.location.origin);
  url.searchParams.set("token", token);
  return url.href;
}

function getErrorMessage(error, fallback) {
  if (error instanceof Error && error.message) {
    return error.message.replace(/^Firebase:\s*/, "");
  }
  return fallback;
}

function showError(message) {
  pageError.textContent = message;
  pageError.classList.remove("hidden");
}

function showFatalError(message) {
  loadingState.classList.add("hidden");
  submitSection.classList.add("hidden");
  confirmationSection.classList.add("hidden");
  threadSection.classList.add("hidden");
  showError(message);
}

function showSection(section) {
  loadingState.classList.add("hidden");
  pageError.classList.add("hidden");
  submitSection.classList.add("hidden");
  confirmationSection.classList.add("hidden");
  threadSection.classList.add("hidden");
  section.classList.remove("hidden");
}

function createReplyToken(length = 10) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const cutoff = 256 - (256 % alphabet.length);
  const randomValues = new Uint8Array(length * 2);
  let token = "";

  // Rejection sampling keeps every character equally likely.
  while (token.length < length) {
    crypto.getRandomValues(randomValues);
    for (const value of randomValues) {
      if (value >= cutoff) {
        continue;
      }

      token += alphabet[value % alphabet.length];
      if (token.length === length) {
        break;
      }
    }
  }

  return token;
}

async function loadFeedbackLink(slug) {
  const linkQuery = query(
    collection(db, "links"),
    where("slug", "==", slug),
    limit(1),
  );
  const snapshot = await getDocs(linkQuery);

  if (snapshot.empty) {
    showFatalError("This feedback link could not be found. Check the link and try again.");
    return;
  }

  const linkDocument = snapshot.docs[0];
  const linkData = linkDocument.data();
  if (typeof linkData.ownerId !== "string" || !linkData.ownerId) {
    showFatalError("This feedback link is unavailable right now.");
    return;
  }

  activeLink = {
    id: linkDocument.id,
    ownerId: linkData.ownerId,
    slug,
  };
  document.querySelector("#feedback-title").textContent =
    typeof linkData.title === "string" && linkData.title.trim()
      ? linkData.title
      : "Leave Feedback";
  document.querySelector("#feedback-prompt").textContent =
    typeof linkData.prompt === "string" ? linkData.prompt : "Share your thoughts.";
  showSection(submitSection);

  try {
    const savedToken = window.localStorage.getItem(replyTokenStorageKey(slug));
    if (savedToken) {
      lastReplyLink.href = replyUrl(savedToken);
      lastReplyLink.classList.remove("hidden");
    }
  } catch {
    showError("Saved reply links are unavailable in this browser.");
  }
}

async function loadReplies(messageId) {
  const repliesQuery = query(
    collection(db, "messages", messageId, "replies"),
    orderBy("createdAt", "desc"),
    limit(50),
  );
  const snapshot = await getDocs(repliesQuery);
  const replies = snapshot.docs.map((replyDocument) => replyDocument.data()).reverse();

  replyList.replaceChildren();
  const hasOwnerReply = replies.some((reply) => reply.senderType === "owner");
  noRepliesMessage.classList.toggle("hidden", hasOwnerReply);

  replies.forEach((reply) => {
    const item = document.createElement("li");
    const sender = document.createElement("strong");
    const text = document.createElement("p");
    const isOwnerReply = reply.senderType === "owner";

    sender.textContent = isOwnerReply ? "Reply from the owner" : "Your follow-up";
    text.textContent = typeof reply.text === "string" ? reply.text : "";
    item.append(sender, text);
    replyList.append(item);
  });
}

async function loadPrivateThread(replyToken) {
  const messageQuery = query(
    collection(db, "messages"),
    where("replyToken", "==", replyToken),
    limit(1),
  );
  const snapshot = await getDocs(messageQuery);

  if (snapshot.empty) {
    showFatalError("This private reply link could not be found. Check the link and try again.");
    return;
  }

  const messageDocument = snapshot.docs[0];
  activeMessage = {
    id: messageDocument.id,
    data: messageDocument.data(),
  };

  document.querySelector("#original-message").textContent =
    typeof activeMessage.data.text === "string" ? activeMessage.data.text : "";
  const originalMood = document.querySelector("#original-mood");
  if (typeof activeMessage.data.moodTag === "string" && activeMessage.data.moodTag) {
    originalMood.textContent = `Mood: ${activeMessage.data.moodTag}`;
    originalMood.classList.remove("hidden");
  } else {
    originalMood.classList.add("hidden");
  }

  await loadReplies(activeMessage.id);
  showSection(threadSection);
}

feedbackForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  pageError.classList.add("hidden");

  const text = feedbackText.value.trim();
  if (!text) {
    showError("Please enter a message before sending.");
    feedbackText.focus();
    return;
  }

  const senderName = showNameCheckbox.checked ? senderNameInput.value.trim() : null;
  if (showNameCheckbox.checked && !senderName) {
    showError("Enter your name, or turn off “Show my name” to stay anonymous.");
    senderNameInput.focus();
    return;
  }

  sendFeedbackButton.disabled = true;
  sendFeedbackButton.textContent = "Sending…";

  try {
    const replyToken = createReplyToken();
    await addDoc(collection(db, "messages"), {
      linkId: activeLink.id,
      ownerId: activeLink.ownerId,
      text,
      moodTag: moodTag.value || null,
      senderName,
      replyToken,
      createdAt: serverTimestamp(),
    });

    document.querySelector("#reply-code").textContent = replyToken;
    const replyLink = document.querySelector("#reply-link");
    replyLink.href = replyUrl(replyToken);
    replyLink.textContent = `/feedback?token=${replyToken}`;
    document.querySelector("#copy-status").textContent = "";
    document.querySelector("#copy-status").classList.add("hidden");
    showSection(confirmationSection);

    try {
      window.localStorage.setItem(replyTokenStorageKey(activeLink.slug), replyToken);
    } catch {
      showError(
        "Your feedback was sent, but this browser could not save the reply link. Keep the link shown above.",
      );
    }
  } catch (error) {
    showError(getErrorMessage(error, "Feedback could not be sent. Please try again."));
  } finally {
    sendFeedbackButton.disabled = false;
    sendFeedbackButton.textContent = "Send Feedback";
  }
});

showNameCheckbox.addEventListener("change", () => {
  const isShowingName = showNameCheckbox.checked;
  nameGroup.classList.toggle("hidden", !isShowingName);
  senderNameInput.required = isShowingName;

  if (!isShowingName) {
    senderNameInput.value = "";
  }
});

document.querySelector("#copy-link").addEventListener("click", async () => {
  const copyStatus = document.querySelector("#copy-status");
  const replyLink = document.querySelector("#reply-link");

  try {
    if (!navigator.clipboard) {
      throw new Error("Copying is not available here. Select and copy the link above.");
    }

    await navigator.clipboard.writeText(replyLink.href);
    copyStatus.textContent = "Link copied. Keep it private so only you can read the replies.";
    copyStatus.classList.remove("hidden");
    pageError.classList.add("hidden");
  } catch (error) {
    showError(getErrorMessage(error, "The link could not be copied. Please copy it manually."));
  }
});

senderReplyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  pageError.classList.add("hidden");

  const text = senderReplyInput.value.trim();
  if (!text) {
    showError("Please enter a follow-up before sending.");
    senderReplyInput.focus();
    return;
  }

  sendReplyButton.disabled = true;
  sendReplyButton.textContent = "Sending…";

  try {
    await addDoc(collection(db, "messages", activeMessage.id, "replies"), {
      senderType: "sender",
      text,
      createdAt: serverTimestamp(),
    });
    senderReplyInput.value = "";
    await loadReplies(activeMessage.id);
  } catch (error) {
    showError(getErrorMessage(error, "Your follow-up could not be sent. Please try again."));
  } finally {
    sendReplyButton.disabled = false;
    sendReplyButton.textContent = "Send Follow-up";
  }
});

const parameters = new URLSearchParams(window.location.search);
const replyToken = parameters.get("token");
const pathSlug = window.location.pathname.replace(/^\/|\/$/g, "");
const linkSlug = parameters.has("link")
  ? parameters.get("link")
  : ["index", "dashboard", "feedback"].includes(pathSlug)
    ? null
    : pathSlug;

loadingState.classList.remove("hidden");
if (replyToken) {
  loadPrivateThread(replyToken).catch((error) => {
    showFatalError(getErrorMessage(error, "This private thread could not be loaded."));
  });
} else if (linkSlug) {
  loadFeedbackLink(linkSlug).catch((error) => {
    showFatalError(getErrorMessage(error, "This feedback form could not be loaded."));
  });
} else {
  showFatalError("This page needs a feedback link or a private reply link to continue.");
}
