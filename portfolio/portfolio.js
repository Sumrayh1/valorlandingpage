"use strict";

const dialog = document.querySelector(".project-dialog");
const gallery = dialog.querySelector(".gallery");
const grid = document.querySelector(".project-grid");
const scrollingPage = document.scrollingElement;
const phoneLayout = matchMedia("(max-width: 767px)");
const panel = dialog.querySelector(".project-panel");
const panelHeader = panel.querySelector(".project-panel-header");
const panelFooter = panel.querySelector(".project-panel-footer");
const mobileIntro = panel.querySelector(".project-mobile-intro");
const projectTitle = panel.querySelector("#project-title");
const projectService = panel.querySelector("#project-service");
const projectNotes = panel.querySelector(".project-notes");
const projectActions = panel.querySelector(".project-actions");
const visitProject = panel.querySelector(".visit-project");
const closeButton = panel.querySelector(".close-project");
const goalToggle = panel.querySelector(".goal-toggle");
const goalDescription = panel.querySelector("#project-description");
let goalAnimation;

function easeScroll(read, write, constrain = value => value) {
    let frame = 0;
    let position = 0;
    let target = 0;
    let previous = 0;

    function advance(time) {
        const elapsed = previous ? Math.min(time - previous, 40) : 16;
        previous = time;
        const distance = target - position;
        if (Math.abs(distance) < 0.5) {
            write(target);
            frame = 0;
            return;
        }
        position += distance * (1 - Math.exp(-elapsed / 155));
        write(position);
        frame = requestAnimationFrame(advance);
    }

    return {
        move(delta) {
            if (!frame) {
                position = target = read();
                previous = 0;
                frame = requestAnimationFrame(advance);
            } else if (delta * (target - position) < 0) {
                target = position;
            }
            target = constrain(target + delta);
        },
        stop() {
            cancelAnimationFrame(frame);
            frame = 0;
        },
        get active() { return frame !== 0; },
    };
}

function wheelPixels(value, mode, pageSize) {
    return value * (mode === 1 ? 16 : mode === 2 ? pageSize : 1);
}

function middleOffset(offset, period) {
    return period + ((offset % period) + period) % period;
}

const pageScroll = easeScroll(
    () => scrollingPage.scrollTop,
    top => { scrollingPage.scrollTop = top; },
    top => Math.max(0, Math.min(top, scrollingPage.scrollHeight - scrollingPage.clientHeight)),
);

window.addEventListener("wheel", event => {
    if (dialog.open || !event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!event.deltaY || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    event.preventDefault();
    pageScroll.move(wheelPixels(event.deltaY, event.deltaMode, scrollingPage.clientHeight));
}, { passive: false });
window.addEventListener("pointerdown", pageScroll.stop, { passive: true });
window.addEventListener("keydown", pageScroll.stop);

const heroMasthead = document.querySelector(".hero .masthead");
const workSection = document.querySelector(".work");
// ponytail: reuse the hero navigation markup for the slim bar.
const scrollMasthead = heroMasthead.cloneNode(true);
scrollMasthead.classList.add("scroll-masthead");
scrollMasthead.inert = true;
document.querySelector("main").before(scrollMasthead);
let previousScrollTop = scrollingPage.scrollTop;

function showScrollMasthead(visible) {
    if (scrollMasthead.inert === !visible) return;
    scrollMasthead.classList.toggle("is-visible", visible);
    scrollMasthead.inert = !visible;
}

function updateScrollMasthead() {
    const scrollTop = scrollingPage.scrollTop;
    const workTop = workSection.getBoundingClientRect().top;
    const masthead = heroMasthead.getBoundingClientRect();
    // The sticky hero header can leave the viewport or be covered by the work section.
    const pastHeroMasthead = masthead.bottom <= 0 || workTop <= Math.max(masthead.top, 0);
    if (dialog.open || workTop >= window.innerHeight || !pastHeroMasthead) {
        showScrollMasthead(false);
    } else {
        // Accumulate small movements so the bar responds to slow scrolling without flickering.
        if (Math.abs(scrollTop - previousScrollTop) < 6) return;
        showScrollMasthead(scrollTop < previousScrollTop);
    }
    previousScrollTop = scrollTop;
}

window.addEventListener("scroll", updateScrollMasthead, { passive: true });
window.addEventListener("resize", updateScrollMasthead);

function mountHorizontalGallery(rows) {
    const events = new AbortController();
    const { signal } = events;

    let period = 0;
    let drag;
    const driver = easeScroll(() => gallery.scrollLeft, write);

    function write(left) {
        if (period) gallery.scrollLeft = middleOffset(left, period);
    }

    function measure() {
        // ponytail: each repeated row has the same width, including its trailing gap.
        const width = rows[1].getBoundingClientRect().width;
        if (!width || width === period) return;
        const left = period ? (gallery.scrollLeft - period) / period * width : 0;
        driver.stop();
        period = width;
        write(left);
    }

    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(rows[1]);

    gallery.addEventListener("wheel", event => {
        if (!period || !event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey) return;
        const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
        if (!delta) return;
        event.preventDefault();
        driver.move(wheelPixels(delta, event.deltaMode, gallery.clientWidth));
    }, { passive: false, signal });

    gallery.addEventListener("keydown", event => {
        const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!direction || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        driver.move(direction * (rows[1].firstElementChild.clientWidth + 20));
    }, { signal });

    gallery.addEventListener("pointerdown", event => {
        driver.stop();
        if (event.pointerType === "touch" || event.button !== 0 || !event.isPrimary) return;
        drag = {
            id: event.pointerId,
            start: event.clientX,
            left: gallery.scrollLeft,
            last: event.clientX,
            time: event.timeStamp,
            speed: 0,
        };
        gallery.setPointerCapture(event.pointerId);
    }, { signal });

    gallery.addEventListener("pointermove", event => {
        if (drag?.id !== event.pointerId) return;
        const distance = drag.start - event.clientX;
        if (Math.abs(distance) < 4 && !gallery.classList.contains("is-dragging")) return;
        gallery.classList.add("is-dragging");
        write(drag.left + distance);
        drag.speed = (drag.last - event.clientX) / Math.max(1, event.timeStamp - drag.time);
        drag.last = event.clientX;
        drag.time = event.timeStamp;
    }, { signal });

    function endDrag(event) {
        if (drag?.id !== event.pointerId) return;
        if (event.type === "pointerup" && event.timeStamp - drag.time < 90) {
            const coast = Math.max(-125, Math.min(125, drag.speed * 85));
            if (Math.abs(coast) > 4) driver.move(coast);
        }
        drag = undefined;
        gallery.classList.remove("is-dragging");
    }
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
        gallery.addEventListener(type, endDrag, { signal });
    }

    // Native swipes retain their momentum across row boundaries. Recenter after a swipe,
    // or before a long swipe reaches the actual end of the repeated track.
    gallery.addEventListener("scroll", () => {
        if (!period || drag || driver.active) return;
        const left = gallery.scrollLeft;
        const end = gallery.scrollWidth - gallery.clientWidth;
        if (left < 40 || left > end - 40) write(left);
    }, { passive: true, signal });
    gallery.addEventListener("scrollend", () => {
        if (!period || drag || driver.active) return;
        const left = gallery.scrollLeft;
        if (left < period - 1 || left >= 2 * period) write(left);
    }, { signal });

    return () => {
        events.abort();
        driver.stop();
        sizes.disconnect();
        gallery.classList.remove("is-dragging");
    };
}

function wrapGalleryMedia(media) {
    const frame = document.createElement("div");
    frame.className = "gallery-media";
    frame.style.aspectRatio = `${media.getAttribute("width")} / ${media.getAttribute("height")}`;
    frame.append(media);
    return frame;
}

function warmProjectImages(card) {
    const template = document.getElementById(card.querySelector(".project-trigger").dataset.project);
    const cover = card.querySelector(".project-cover");
    const firstStill = template.content.querySelector("img");
    // ponytail: warm the first two stills as the card appears, with native image caching.
    for (const source of [cover.dataset.overlaySrc, firstStill.getAttribute("src")]) {
        const image = new Image();
        image.fetchPriority = "low";
        image.src = source;
    }
}

function mountGallery(template, cover) {
    const row = template.content.firstElementChild.cloneNode(true);
    row.replaceChildren(...[...row.children].map(media => {
        if (media.tagName === "IMG") media.loading = "eager";
        return wrapGalleryMedia(media);
    }));
    const lead = document.createElement("img");
    lead.fetchPriority = "high";
    lead.src = cover.dataset.overlaySrc;
    lead.alt = cover.alt;
    lead.width = Number(cover.getAttribute("width")) / 2;
    lead.height = Number(cover.getAttribute("height")) / 2;
    lead.decoding = "async";
    const leadFrame = wrapGalleryMedia(lead);
    const mobile = phoneLayout.matches;
    let stopHorizontalScroll;
    if (mobile) {
        // ponytail: one copy of the media and native vertical scrolling on phones.
        lead.className = "project-lead";
        lead.loading = "eager";
        const meta = document.createElement("div");
        meta.className = "project-gallery-meta";
        meta.append(projectService, visitProject);
        gallery.replaceChildren(leadFrame, meta, row);
    } else {
        row.prepend(leadFrame);
        const before = row.cloneNode(true);
        const after = row.cloneNode(true);
        before.setAttribute("aria-hidden", "true");
        after.setAttribute("aria-hidden", "true");
        const rows = [before, row, after];
        gallery.replaceChildren(...rows);
        stopHorizontalScroll = mountHorizontalGallery(rows);
    }

    const root = mobile ? dialog : gallery;
    const lifetime = new AbortController();
    const { signal } = lifetime;

    for (const image of gallery.querySelectorAll("img")) {
        if (image.complete && image.naturalWidth) continue;
        const frame = image.parentElement;
        frame.classList.add("is-loading");
        image.decode().then(() => {
            frame.classList.replace("is-loading", "is-ready");
        }, () => {
            if (signal.aborted) return;
            frame.classList.replace("is-loading", "is-unavailable");
            const message = document.createElement("span");
            message.className = "gallery-image-unavailable";
            message.textContent = "Image unavailable";
            frame.append(message);
        });
    }

    const videos = gallery.querySelectorAll("video");
    const playback = new IntersectionObserver(entries => {
        if (signal.aborted) return;
        for (const { target, intersectionRatio } of entries) {
            const clip = target.parentElement;
            if (intersectionRatio >= 0.25) {
                if (!target.paused) continue;
                if (target.readyState < 3) {
                    clip.classList.remove("is-ready");
                    clip.classList.add("is-loading");
                }
                target.play().catch(() => clip.classList.remove("is-loading"));
            } else {
                clip.classList.remove("is-loading");
                target.pause();
            }
        }
    }, { root, threshold: 0.25 });
    for (const video of videos) {
        const clip = video.parentElement;
        video.muted = true;
        video.addEventListener("waiting", () => {
            if (video.paused) return;
            clip.classList.remove("is-ready");
            clip.classList.add("is-loading");
        }, { signal });
        video.addEventListener("playing", () => clip.classList.replace("is-loading", "is-ready"), { signal });
        for (const event of ["pause", "error"]) {
            video.addEventListener(event, () => clip.classList.remove("is-loading"), { signal });
        }
        playback.observe(video);
    }
    const openingVideo = row.querySelector("video");
    openingVideo.preload = "auto";
    openingVideo.load();

    return () => {
        lifetime.abort();
        stopHorizontalScroll?.();
        playback.disconnect();
        for (const video of videos) {
            video.pause();
            video.removeAttribute("src");
            video.load();
        }
        gallery.replaceChildren();
    };
}

// ponytail: one player, with no video request until the pointer rests on a card.
const hoverAvailable = matchMedia("(any-hover: hover) and (any-pointer: fine)");
const hoverVideo = document.createElement("video");
hoverVideo.className = "project-preview";
hoverVideo.muted = hoverVideo.defaultMuted = true;
hoverVideo.playsInline = hoverVideo.loop = true;
hoverVideo.preload = "none";
hoverVideo.setAttribute("aria-hidden", "true");
let hoverTimer;
let hoverAttempt = 0;

function stopHoverPreview() {
    clearTimeout(hoverTimer);
    hoverAttempt++;
    if (!hoverVideo.hasAttribute("src")) return;
    hoverVideo.pause();
    hoverVideo.classList.remove("is-playing");
    hoverVideo.remove();
    hoverVideo.removeAttribute("src");
    hoverVideo.load();
}

function queueHoverPreview(event) {
    if (phoneLayout.matches || event.pointerType !== "mouse" || !hoverAvailable.matches || dialog.open) return;
    const card = event.currentTarget;
    stopHoverPreview();
    const attempt = hoverAttempt;
    hoverTimer = setTimeout(async () => {
        if (dialog.open || document.hidden || !card.matches(":hover")) return;
        card.querySelector(".project-cover").after(hoverVideo);
        hoverVideo.src = card.dataset.preview;
        try {
            await hoverVideo.play();
            if (attempt === hoverAttempt) hoverVideo.classList.add("is-playing");
        } catch {
            if (attempt === hoverAttempt) stopHoverPreview();
        }
    }, 200);
}

document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopHoverPreview();
});

let opener;
let currentProject;
let unmountGallery;
let pressedBackdrop = false;

function placeOverlayControls() {
    // ponytail: move the same controls so their reading and tab order match the layout.
    if (phoneLayout.matches) {
        panel.prepend(closeButton);
        mobileIntro.append(projectNotes);
        gallery.tabIndex = -1;
    } else {
        panelHeader.append(closeButton);
        projectTitle.after(projectService);
        panelFooter.prepend(projectNotes);
        projectActions.prepend(visitProject);
        gallery.tabIndex = 0;
    }
}

function setGoalExpanded(expanded, animate = false) {
    const start = animate ? goalDescription.getBoundingClientRect().height : 0;
    goalAnimation?.cancel();
    goalAnimation = undefined;
    goalDescription.classList.remove("is-resizing");
    goalToggle.setAttribute("aria-expanded", String(expanded));
    goalToggle.textContent = expanded ? "Read Less" : "Read More";
    if (!animate) return;

    // ponytail: measure the two natural text heights so wrapping can vary by phone.
    const end = goalDescription.getBoundingClientRect().height;
    if (start === end) return;
    goalDescription.classList.add("is-resizing");
    const animation = goalDescription.animate({ height: [start + "px", end + "px"] }, {
        duration: 360,
        easing: "cubic-bezier(.25, .7, .3, 1)",
    });
    goalAnimation = animation;
    animation.onfinish = () => {
        if (goalAnimation !== animation) return;
        goalDescription.classList.remove("is-resizing");
        goalAnimation = undefined;
    };
}

goalToggle.addEventListener("click", () => setGoalExpanded(goalToggle.getAttribute("aria-expanded") === "false", true));
placeOverlayControls();
phoneLayout.addEventListener("change", () => {
    stopHoverPreview();
    unmountGallery?.();
    placeOverlayControls();
    if (dialog.open && currentProject) {
        dialog.scrollTop = 0;
        unmountGallery = mountGallery(currentProject, opener.closest(".project-card").querySelector(".project-cover"));
    }
});

grid.addEventListener("click", event => {
    const trigger = event.target.closest(".project-trigger");
    const template = trigger && document.getElementById(trigger.dataset.project);
    if (!template || dialog.open) return;
    const card = trigger.closest(".project-card");

    stopHoverPreview();
    opener = trigger;
    currentProject = template;
    pageScroll.stop();
    projectTitle.textContent = trigger.textContent;
    visitProject.href = template.dataset.url;
    projectService.textContent = card.querySelector(".project-service").textContent;
    setGoalExpanded(false);
    dialog.querySelector("#project-goal").textContent = template.dataset.goal;
    showScrollMasthead(false);
    document.documentElement.classList.add("dialog-open");
    dialog.showModal();
    dialog.scrollTop = 0;
    unmountGallery = mountGallery(template, card.querySelector(".project-cover"));
});

async function closeProject() {
    if (dialog.classList.contains("is-closing")) return;
    dialog.classList.add("is-closing");
    // ponytail: let CSS finish sliding before the native dialog restores focus.
    const slide = dialog.getAnimations().find(animation => animation.transitionProperty === "transform");
    await slide?.finished.catch(() => {});
    dialog.close();
    dialog.classList.remove("is-closing");
}

closeButton.addEventListener("click", closeProject);
dialog.addEventListener("cancel", event => {
    event.preventDefault();
    closeProject();
});

dialog.addEventListener("pointerdown", event => { pressedBackdrop = event.target === dialog; });
dialog.addEventListener("click", event => {
    if (pressedBackdrop && event.target === dialog) closeProject();
    pressedBackdrop = false;
});

dialog.addEventListener("close", () => {
    unmountGallery?.();
    unmountGallery = undefined;
    currentProject = undefined;
    pressedBackdrop = false;
    previousScrollTop = scrollingPage.scrollTop;
    document.documentElement.classList.remove("dialog-open");
    opener?.focus({ preventScroll: true });
    opener = undefined;
});

const reveals = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.classList.replace("reveal-pending", "reveal-visible");
        if (target.dataset.preview) warmProjectImages(target);
        reveals.unobserve(target);
    }
}, { threshold: 0.08 });

for (const target of document.querySelectorAll(".work-intro, .project-card")) {
    target.classList.add("reveal-pending");
    reveals.observe(target);
    if (target.dataset.preview) {
        target.addEventListener("pointerenter", queueHoverPreview);
        target.addEventListener("pointerleave", stopHoverPreview);
    }
}
