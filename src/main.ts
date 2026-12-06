import './style.css';
import { PORTFOLIOS } from './portfolios';
import { createLiquidRevealStage, type StageHandle } from './stages/liquidRevealStage';
import { createMomentumObjectsStage } from './stages/momentumObjectsStage';
import { createParticleStage } from './stages/particleStage';

type Mode = 'liquid' | 'momentum' | 'particles';

const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let shouldAnimate = !prefersReduced;
let activeIndex = 0;
let activeMode: Mode = 'liquid';
let currentStage: StageHandle | null = null;

const app = document.getElementById('app')!;
app.innerHTML = `
  <div class="min-h-screen bg-[#0a0a0a] text-white">
    <header class="border-b border-neutral-800/80 bg-[#0a0a0a]/95">
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <a href="./" class="text-lg font-bold tracking-tight text-white">Prasad</a>

        <nav aria-label="Portfolio links" class="flex items-center gap-4 text-sm text-neutral-400 sm:gap-6">
          <a href="./1/" class="transition-colors hover:text-white">01 Main</a>
          <a href="./2/" class="transition-colors hover:text-white">02 Terminal</a>
          <a href="./3/" class="transition-colors hover:text-white">03 3D Showcase</a>
          ${
            prefersReduced
              ? ''
              : `<button id="motion-toggle" type="button" class="rounded-md border border-neutral-800 bg-neutral-900 px-2.5 py-1 text-xs text-neutral-300 transition-colors hover:border-neutral-600 hover:text-white">Pause</button>`
          }
        </nav>
      </div>
    </header>

    <main class="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-14">
      <div class="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <!-- Left Column: Un-slopped prasad-portfolio style edition picker -->
        <section class="lg:col-span-5">
          <div class="inline-flex items-center gap-2 rounded-full border border-neutral-800 bg-neutral-900/80 px-3 py-1 text-xs text-neutral-300">
            <span class="h-2 w-2 rounded-full bg-emerald-400" aria-hidden="true"></span>
            <span>THREE LIVE PORTFOLIOS</span>
          </div>

          <h1 class="mt-5 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Prasad Gaikawada
          </h1>

          <div id="edition-list" class="mt-6 space-y-3"></div>
        </section>

        <!-- Right Column: Three.js Interactive WebGL Lab -->
        <section class="lg:col-span-7">
          <div class="overflow-hidden rounded-xl border border-neutral-800 bg-[#111111]">
            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 px-3 py-2.5">
              <div role="tablist" aria-label="WebGL interaction mode" class="flex flex-wrap gap-1.5">
                <button type="button" data-mode="liquid" role="tab" aria-selected="true" class="mode-btn rounded-md px-3 py-1.5 text-xs transition-colors">
                  Liquid Reveal
                </button>
                 <!-- <button type="button" data-mode="momentum" role="tab" aria-selected="false" class="mode-btn rounded-md px-3 py-1.5 text-xs transition-colors">-->
                  <!--  Click Momentum-->
                  <!--</button>-->
                <button type="button" data-mode="particles" role="tab" aria-selected="false" class="mode-btn rounded-md px-3 py-1.5 text-xs transition-colors">
                  Particle Disintegration
                </button>
              </div>

              <button id="stage-action" type="button" class="rounded-md border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-xs text-neutral-300 transition-colors hover:border-neutral-600 hover:text-white">
                Lock reveal
              </button>
            </div>

            <div id="webgl-stage" class="relative aspect-[16/10] w-full bg-[#0a0a0a]"></div>

            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-800 px-4 py-2.5 text-xs text-neutral-400">
              <span id="stage-hint">Move cursor across canvas to melt through to edition 02 underneath</span>
              <span id="stage-target" class="text-neutral-300"></span>
            </div>
          </div>
        </section>
      </div>
    </main>
  </div>
`;

const editionListEl = document.getElementById('edition-list')!;
const stageEl = document.getElementById('webgl-stage')!;
const stageHintEl = document.getElementById('stage-hint')!;
const stageTargetEl = document.getElementById('stage-target')!;
const stageActionBtn = document.getElementById('stage-action')!;
const motionToggleBtn = document.getElementById('motion-toggle');
const modeBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.mode-btn'));

const MODE_COPY: Record<Mode, { hint: string; action: string }> = {
  liquid: {
    hint: 'Move cursor over the preview to reveal another portfolio underneath (click to lock)',
    action: 'Toggle lock',
  },
  momentum: {
    hint: 'Approach objects to nudge them; click any 3D shape for physics momentum & color cycle',
    action: 'Impulse all',
  },
  particles: {
    hint: 'Pass cursor through 5,760 sampled particles to scatter & watch smooth regeneration',
    action: 'Scatter / Reform',
  },
};

function renderEditionCards() {
  editionListEl.innerHTML = PORTFOLIOS.map((p, idx) => {
    const active = idx === activeIndex;
    return `
      <div
        data-card-index="${idx}"
        class="rounded-xl border p-4 transition-colors ${
          active ? 'border-neutral-500 bg-[#161616]' : 'border-neutral-800 bg-[#111111] hover:border-neutral-700'
        }"
      >
        <div class="flex items-start justify-between gap-3">
          <button
            type="button"
            data-select-index="${idx}"
            class="flex-1 text-left focus:outline-none"
          >
            <div class="flex items-center gap-2 text-xs text-neutral-400">
              <span>${p.number}</span>
              <span>·</span>
              <span>${p.label}</span>
            </div>
            <div class="mt-1 text-base font-semibold text-white">${p.title}</div>
            <p class="mt-1 text-xs leading-relaxed text-neutral-400">${p.description}</p>
          </button>

          <a
            href="${p.shortPath}"
            class="${
              active
                ? 'bg-white text-black hover:bg-neutral-200'
                : 'border border-neutral-800 bg-neutral-900 text-neutral-200 hover:border-neutral-600'
            } shrink-0 rounded-md px-3 py-2 text-xs font-medium transition-colors"
          >
            Open →
          </a>
        </div>
      </div>
    `;
  }).join('');

  editionListEl.querySelectorAll<HTMLButtonElement>('[data-select-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.selectIndex);
      setActivePortfolio(idx);
    });
  });

  const active = PORTFOLIOS[activeIndex];
  stageTargetEl.textContent = `/portfolio/${active.id}`;
}

function updateModeButtons() {
  modeBtns.forEach((btn) => {
    const isSel = btn.dataset.mode === activeMode;
    btn.setAttribute('aria-selected', String(isSel));
    btn.className = `mode-btn rounded-md px-3 py-1.5 text-xs transition-colors ${
      isSel
        ? 'bg-white text-black font-medium'
        : 'text-neutral-400 hover:bg-neutral-900 hover:text-white'
    }`;
  });
  stageHintEl.textContent = MODE_COPY[activeMode].hint;
  stageActionBtn.textContent = MODE_COPY[activeMode].action;
}

function mountStage() {
  currentStage?.dispose();
  currentStage = null;

  const edition = PORTFOLIOS[activeIndex];
  if (activeMode === 'liquid') {
    currentStage = createLiquidRevealStage(
      stageEl,
      edition.previewSrc,
      edition.underlaySrc,
      shouldAnimate
    );
  } else if (activeMode === 'momentum') {
    currentStage = createMomentumObjectsStage(stageEl, activeIndex, shouldAnimate, (hitIdx) => {
      activeIndex = hitIdx;
      renderEditionCards();
    });
  } else {
    currentStage = createParticleStage(stageEl, edition.previewSrc, shouldAnimate);
  }
}

function setActivePortfolio(idx: number) {
  if (idx === activeIndex && currentStage) return;
  activeIndex = idx;
  renderEditionCards();

  const edition = PORTFOLIOS[activeIndex];
  currentStage?.setTextures?.(edition.previewSrc, edition.underlaySrc);
  currentStage?.setActiveIndex?.(activeIndex);
}

modeBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const nextMode = btn.dataset.mode as Mode;
    if (nextMode === activeMode) return;
    activeMode = nextMode;
    updateModeButtons();
    mountStage();
  });
});

stageActionBtn.addEventListener('click', () => {
  currentStage?.triggerAction?.();
});

motionToggleBtn?.addEventListener('click', () => {
  shouldAnimate = !shouldAnimate;
  motionToggleBtn.textContent = shouldAnimate ? 'Pause' : 'Play';
  currentStage?.setAnimate(shouldAnimate);
});

renderEditionCards();
updateModeButtons();
mountStage();
