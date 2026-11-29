// Own step visibility, browser history, scroll position, and focus handoffs.
import { getRequiredElement } from './dom';

const wordmark = getRequiredElement('wordmark', HTMLAnchorElement);
const checkAnother = getRequiredElement('check-another', HTMLAnchorElement);
const headerCheckAnother = getRequiredElement('header-check-another', HTMLAnchorElement);
const stepProgress = getRequiredElement('step-progress', HTMLElement);
const stepOneHeading = getRequiredElement('hero-title', HTMLHeadingElement);
const resultsHeading = getRequiredElement('results-title', HTMLHeadingElement);
const stepAnnouncement = getRequiredElement('step-announcement', HTMLParagraphElement);
const chooseCard = getRequiredElement('choose-card', HTMLElement);
const stepOneExtras = getRequiredElement('step-one-extras', HTMLDivElement);
const optOutCard = getRequiredElement('opt-out-setup', HTMLElement);
const resultsCard = getRequiredElement('results-card', HTMLElement);
const progressStepNames = ['choose', 'opt-out', 'results'] as const;
const progressLabels = ['Choose list', 'Confirm opt-outs', 'Results'] as const;
const progressSteps = progressStepNames.map((step) =>
  getRequiredElement(`progress-step-${step}`, HTMLLIElement),
);
const progressConnectors = Array.from(
  stepProgress.querySelectorAll<HTMLLIElement>('.step-progress-connector'),
);
const progressMobileLabel = getRequiredElement('progress-mobile-label', HTMLSpanElement);
const progressMobileBars = progressStepNames.map((step) =>
  getRequiredElement(`progress-mobile-bar-${step}`, HTMLSpanElement),
);
let hasResultsHistoryEntry = false;

type ProgressStep = typeof progressStepNames[number];

function setProgressStep(step: ProgressStep) {
  const activeIndex = progressStepNames.indexOf(step);
  progressSteps.forEach((element, index) => {
    const current = index === activeIndex;
    element.classList.toggle('is-current', current);
    element.classList.toggle('is-complete', index < activeIndex);
    const number = element.querySelector<HTMLElement>('.step-progress-number');
    const check = element.querySelector<SVGSVGElement>('.step-progress-check');
    if (number) number.hidden = index < activeIndex;
    if (check) check.toggleAttribute('hidden', index >= activeIndex);
    if (current) element.setAttribute('aria-current', 'step');
    else element.removeAttribute('aria-current');
  });
  progressConnectors.forEach((connector, index) => {
    connector.classList.toggle('is-complete', index < activeIndex);
  });
  progressMobileLabel.textContent = `${activeIndex + 1} of 3 · ${progressLabels[activeIndex]}`;
  progressMobileBars.forEach((bar, index) => {
    bar.classList.toggle('is-current', index === activeIndex);
    bar.classList.toggle('is-complete', index < activeIndex);
  });
}

function isModifiedClick(event: MouseEvent): boolean {
  return event.button !== 0
    || event.ctrlKey
    || event.metaKey
    || event.shiftKey
    || event.altKey;
}

function scrollToTop() {
  window.scrollTo({
    top: 0,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
}

export function connectNavigation(reset: () => void) {
  function showStepOne() {
    hasResultsHistoryEntry = false;
    reset();
    chooseCard.prepend(stepProgress);
    setProgressStep('choose');
    resultsCard.hidden = true;
    optOutCard.hidden = true;
    chooseCard.hidden = false;
    stepOneExtras.hidden = false;
    headerCheckAnother.hidden = true;
    stepAnnouncement.textContent = 'Started over. Choose a file to check.';
    scrollToTop();
    stepOneHeading.focus({ preventScroll: true });
  }

  function showResults() {
    resultsCard.prepend(stepProgress);
    setProgressStep('results');
    chooseCard.hidden = true;
    optOutCard.hidden = true;
    resultsCard.hidden = false;
    stepOneExtras.hidden = true;
    headerCheckAnother.hidden = false;
    if (!hasResultsHistoryEntry) {
      window.history.pushState({ listCheckStep: 'results' }, '', window.location.href);
      hasResultsHistoryEntry = true;
    }
    resultsHeading.focus({ preventScroll: true });
    resultsHeading.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    });
  }

  wordmark.addEventListener('click', (event) => {
    if (isModifiedClick(event)) return;
    event.preventDefault();
    if (resultsCard.hidden) scrollToTop();
    else showStepOne();
  });
  const resetLink = (event: MouseEvent) => {
    if (isModifiedClick(event)) return;
    event.preventDefault();
    showStepOne();
  };
  checkAnother.addEventListener('click', resetLink);
  headerCheckAnother.addEventListener('click', resetLink);
  window.addEventListener('popstate', () => {
    if (hasResultsHistoryEntry) showStepOne();
  });

  return {
    showResults,
    showOptOutPanel() {
      optOutCard.prepend(stepProgress);
      setProgressStep('opt-out');
      resultsCard.hidden = true;
      chooseCard.hidden = true;
      optOutCard.hidden = false;
      stepOneExtras.hidden = true;
      headerCheckAnother.hidden = true;
    },
    showChooseStep() {
      chooseCard.prepend(stepProgress);
      setProgressStep('choose');
      chooseCard.hidden = false;
      optOutCard.hidden = true;
      resultsCard.hidden = true;
      stepOneExtras.hidden = false;
      headerCheckAnother.hidden = true;
    },
    showStepOne,
  };
}
