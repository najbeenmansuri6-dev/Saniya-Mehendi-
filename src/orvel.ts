import { createRingCursor, RingCursorController } from './cursor';
import {
  BASE_DESIGNS,
  BRAND,
  CATEGORIES,
  CURVES,
  DEFAULT_REVIEWS,
  DesignDef,
  FilterFamily,
  GALLERY_FILTERS,
  GalleryApiItem,
  GalleryFilterLabel,
  MEHENDI_MEDIA,
  Metrics,
  SMALL_OVAL_IDS,
  START_CATEGORY_INDEX,
  WIDE_SINGLE_SLOT,
  WIDE_SLOTS,
  computeMetrics,
  cssBezier,
  getDesignDescription,
  getOrderedDesignIds,
  isTouchDevice,
  loadUserReviews,
  makeBezier,
  mapGalleryApiToDesigns,
  prefersReducedMotion,
  saveUserReviews,
} from './data';
import { OvalNode } from './oval';
import {
  AboutViewHandle,
  BookingViewHandle,
  ContactViewHandle,
  NavTarget,
  ReviewsViewHandle,
  createAboutView,
  createBookingView,
  createContactView,
  createReviewsView,
} from './sections';

type ViewName = 'categories' | 'products' | 'product' | 'booking' | 'reviews' | 'about' | 'contact';

interface HistoryState {
  view: ViewName;
  cat: number;
  filter: FilterFamily;
  tag: GalleryFilterLabel;
  designId: number;
}

interface GridRect {
  cx: number;
  cy: number;
  w: number;
  h: number;
  row: number;
  col: number;
}

const WORD_EASE = makeBezier(CURVES.word);
const PAIR_EASE = makeBezier(CURVES.pair);
const SLIDE_EASE = makeBezier(CURVES.slide);
const DROP_EASE = makeBezier(CURVES.drop);
const PANEL_EASE = makeBezier(CURVES.panel);
const UP_EASE = makeBezier(CURVES.up);
const ARC_EASE = makeBezier(CURVES.arc);
const SOFT_EASE = makeBezier(CURVES.soft);
const GAP_CLOSE_EASE = makeBezier(CURVES.gapClose);
const RISE_EASE = makeBezier(CURVES.rise);

const STEP_COOLDOWN_MS = 1100;
const WHEEL_GAP_MS = 180;

export function createOrvelApp(root: HTMLElement): () => void {
  const app = document.createElement('div');
  app.className = 'orvel-app';
  root.appendChild(app);

  // Live gallery designs loaded from backend API (seeded with BASE_DESIGNS for instant first paint)
  let allDesigns: DesignDef[] = BASE_DESIGNS.slice();
  const getAllDesigns = (): DesignDef[] => allDesigns;
  const findDesign = (id: number): DesignDef =>
    allDesigns.find((d) => d.id === id) ?? allDesigns[0] ?? BASE_DESIGNS[0];

  // State
  let metrics: Metrics = computeMetrics(window.innerWidth, window.innerHeight);
  let currentView: ViewName = 'categories';
  let activeCatIndex = START_CATEGORY_INDEX;
  let activeFilter: FilterFamily = 'all';
  let activeTag: GalleryFilterLabel = 'ALL DESIGNS';
  let activeDesignId = 0;
  let isTransitioning = false;
  let pendingResize = false;
  let resizeTimer: number | null = null;
  let destroyed = false;
  let pendingOpenAfterStep = false;
  let activeTouchOval: OvalNode | null = null;
  let drawerOpen = false;

  const wordWidths: number[] = new Array(CATEGORIES.length).fill(320);

  // Active hairline state
  let hairlineY = metrics.catActiveY;
  let hairlineGap = 0;

  // Ring cursor (original physics preserved verbatim)
  const cursor: RingCursorController = createRingCursor(app);

  // Preload hidden layer (decodes every Mehendi photo once invisibly)
  const preloadLayer = document.createElement('div');
  preloadLayer.className = 'orvel-preload';
  preloadLayer.setAttribute('aria-hidden', 'true');
  Object.values(MEHENDI_MEDIA).forEach((url) => {
    const d = document.createElement('div');
    d.style.width = '2px';
    d.style.height = '2px';
    d.style.backgroundImage = `url("${url}")`;
    d.style.backgroundSize = 'cover';
    preloadLayer.appendChild(d);
  });
  app.appendChild(preloadLayer);

  // Solid Panel Background (z: 5, strictly behind hairline z: 10 and views z: 15)
  const panelBg = document.createElement('div');
  panelBg.className = 'orvel-panel-bg';
  panelBg.setAttribute('aria-hidden', 'true');
  app.appendChild(panelBg);

  // Shared Hairline (z: 10, strictly above panelBg, strictly behind ovals & words)
  const hairlineLayer = document.createElement('div');
  hairlineLayer.className = 'orvel-hairline-layer';
  hairlineLayer.setAttribute('aria-hidden', 'true');
  const segLeft = document.createElement('div');
  segLeft.className = 'orvel-hairline-seg';
  segLeft.style.transformOrigin = 'left center';
  const segRight = document.createElement('div');
  segRight.className = 'orvel-hairline-seg';
  segRight.style.transformOrigin = 'right center';
  hairlineLayer.appendChild(segLeft);
  hairlineLayer.appendChild(segRight);
  app.appendChild(hairlineLayer);

  // --- Shared View Containers ---
  const viewCategories = document.createElement('section');
  viewCategories.className = 'orvel-view';
  viewCategories.setAttribute('aria-label', 'Home and Categories');
  viewCategories.dataset.view = 'categories';

  const viewProducts = document.createElement('section');
  viewProducts.className = 'orvel-view';
  viewProducts.setAttribute('aria-label', 'Mehendi Gallery');
  viewProducts.dataset.view = 'products';

  const viewProduct = document.createElement('section');
  viewProduct.className = 'orvel-view';
  viewProduct.setAttribute('aria-label', 'Design detail');
  viewProduct.dataset.view = 'product';

  app.appendChild(viewCategories);
  app.appendChild(viewProducts);
  app.appendChild(viewProduct);

  // --- Editorial Content Views (Booking, Reviews, About, Contact) ---
  const navigateTo = (target: NavTarget) => {
    if (isTransitioning) return;
    closeDrawer();
    if (target === 'categories') {
      if (currentView === 'categories') return;
      activeFilter = 'all';
      activeTag = 'ALL DESIGNS';
      transitionPanel('categories');
      syncHistory(true);
    } else if (target === 'products') {
      if (currentView === 'products') return;
      if (currentView === 'categories') {
        transitionCategoriesToProducts(activeCatIndex, 'all', 'ALL DESIGNS');
      } else {
        transitionPanel('products');
        syncHistory(true);
      }
    } else if (target === currentView) {
      return;
    } else {
      transitionPanel(target);
      syncHistory(true);
    }
  };

  const bookingView: BookingViewHandle = createBookingView({
    showcaseDesign: findDesign(0),
    onNav: navigateTo,
    isTouchMode: isTouchDevice,
  });

  const savedReviews = loadUserReviews();
  const reviewsView: ReviewsViewHandle = createReviewsView({
    initialReviews: savedReviews && savedReviews.length > 0 ? savedReviews : DEFAULT_REVIEWS,
    onSaveReviews: saveUserReviews,
    onNav: navigateTo,
  });

  const aboutView: AboutViewHandle = createAboutView({
    artistDesign: findDesign(2),
    onNav: navigateTo,
    isTouchMode: isTouchDevice,
  });

  const contactView: ContactViewHandle = createContactView({
    showcaseDesign: findDesign(4),
    onNav: navigateTo,
    isTouchMode: isTouchDevice,
  });

  app.appendChild(bookingView.el);
  app.appendChild(reviewsView.el);
  app.appendChild(aboutView.el);
  app.appendChild(contactView.el);

  const viewMap: Record<ViewName, HTMLElement> = {
    categories: viewCategories,
    products: viewProducts,
    product: viewProduct,
    booking: bookingView.el,
    reviews: reviewsView.el,
    about: aboutView.el,
    contact: contactView.el,
  };

  // --- Shared Navbar ---
  const navbar = document.createElement('header');
  navbar.className = 'orvel-navbar';
  const navBackdrop = document.createElement('div');
  navBackdrop.className = 'orvel-nav-backdrop';
  navbar.appendChild(navBackdrop);

  const brandBtn = document.createElement('button');
  brandBtn.type = 'button';
  brandBtn.className = 'orvel-nav-btn';
  brandBtn.textContent = BRAND.name;
  brandBtn.setAttribute('aria-label', `${BRAND.name} Home`);

  // Desktop inline nav links (shown when W >= 1040)
  const navLinksWrap = document.createElement('nav');
  navLinksWrap.className = 'orvel-nav-links';
  navLinksWrap.setAttribute('aria-label', 'Primary navigation');

  const navItems: Array<{ label: string; target: NavTarget; isCta?: boolean }> = [
    { label: 'HOME', target: 'categories' },
    { label: 'GALLERY', target: 'products' },
    { label: 'ABOUT', target: 'about' },
    { label: 'REVIEWS', target: 'reviews' },
    { label: 'CONTACT', target: 'contact' },
    { label: 'BOOK NOW', target: 'booking', isCta: true },
  ];

  const desktopNavBtns: Array<{ target: NavTarget; btn: HTMLButtonElement }> = [];
  navItems.forEach(({ label, target, isCta }) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = isCta ? 'orvel-nav-btn is-cta' : 'orvel-nav-btn';
    b.textContent = label;
    b.addEventListener('click', () => navigateTo(target));
    navLinksWrap.appendChild(b);
    desktopNavBtns.push({ target, btn: b });
  });

  // Compact controls for tablet/phone
  const menuBtn = document.createElement('button');
  menuBtn.type = 'button';
  menuBtn.className = 'orvel-nav-btn';
  menuBtn.textContent = 'MENU';
  menuBtn.setAttribute('aria-expanded', 'false');

  const bookTopBtn = document.createElement('button');
  bookTopBtn.type = 'button';
  bookTopBtn.className = 'orvel-nav-btn is-cta';
  bookTopBtn.textContent = 'BOOK NOW';

  navbar.appendChild(brandBtn);
  navbar.appendChild(navLinksWrap);
  navbar.appendChild(menuBtn);
  navbar.appendChild(bookTopBtn);
  app.appendChild(navbar);

  // --- Mobile / Tablet Drawer Menu ---
  const drawer = document.createElement('div');
  drawer.className = 'orvel-drawer';
  drawer.setAttribute('aria-hidden', 'true');

  const drawerTop = document.createElement('div');
  drawerTop.style.display = 'flex';
  drawerTop.style.justifyContent = 'space-between';
  drawerTop.style.alignItems = 'center';
  const drawerBrand = document.createElement('div');
  drawerBrand.style.fontFamily = 'var(--font-sans)';
  drawerBrand.style.fontSize = '12px';
  drawerBrand.style.letterSpacing = '0.2em';
  drawerBrand.style.color = 'var(--secondary)';
  drawerBrand.textContent = BRAND.name;
  const drawerClose = document.createElement('button');
  drawerClose.type = 'button';
  drawerClose.className = 'orvel-sheet-close';
  drawerClose.textContent = 'CLOSE';
  drawerTop.appendChild(drawerBrand);
  drawerTop.appendChild(drawerClose);

  const drawerLinks = document.createElement('nav');
  drawerLinks.className = 'orvel-drawer-links';
  drawerLinks.setAttribute('aria-label', 'Menu navigation');
  [
    { label: 'HOME', target: 'categories' as NavTarget },
    { label: 'GALLERY', target: 'products' as NavTarget },
    { label: 'ABOUT', target: 'about' as NavTarget },
    { label: 'REVIEWS', target: 'reviews' as NavTarget },
    { label: 'BOOK NOW', target: 'booking' as NavTarget },
    { label: 'CONTACT', target: 'contact' as NavTarget },
  ].forEach(({ label, target }) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'orvel-drawer-link';
    b.textContent = label;
    b.addEventListener('click', () => navigateTo(target));
    drawerLinks.appendChild(b);
  });

  const drawerBottom = document.createElement('div');
  drawerBottom.style.display = 'flex';
  drawerBottom.style.flexDirection = 'column';
  drawerBottom.style.gap = '10px';
  drawerBottom.style.fontSize = '12px';
  drawerBottom.style.letterSpacing = '0.14em';
  drawerBottom.style.color = 'var(--secondary)';
  const drawerLoc = document.createElement('div');
  drawerLoc.textContent = BRAND.locationShort;
  const drawerContact = document.createElement('div');
  drawerContact.textContent = `WHATSAPP: ${BRAND.whatsappDisplay} · ${BRAND.instagramHandle.toUpperCase()}`;
  drawerBottom.appendChild(drawerLoc);
  drawerBottom.appendChild(drawerContact);

  drawer.appendChild(drawerTop);
  drawer.appendChild(drawerLinks);
  drawer.appendChild(drawerBottom);
  app.appendChild(drawer);

  function openDrawer() {
    drawerOpen = true;
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    menuBtn.setAttribute('aria-expanded', 'true');
    if (prefersReducedMotion()) {
      drawer.style.transform = 'translate3d(0, 0, 0)';
      drawer.style.backgroundColor = 'var(--bg)';
    } else {
      drawer.style.transition = `transform 0.52s ${cssBezier(CURVES.panel)}, background-color 0.45s ease`;
      drawer.style.backgroundColor = 'rgb(165, 141, 128)';
      requestAnimationFrame(() => {
        drawer.style.transform = 'translate3d(0, 0, 0)';
        drawer.style.backgroundColor = 'var(--bg)';
      });
    }
  }

  function closeDrawer() {
    if (!drawerOpen) return;
    drawerOpen = false;
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    menuBtn.setAttribute('aria-expanded', 'false');
    if (prefersReducedMotion()) {
      drawer.style.transform = 'translate3d(0, 100%, 0)';
    } else {
      drawer.style.transition = `transform 0.42s ${cssBezier(CURVES.panel)}`;
      drawer.style.transform = 'translate3d(0, 100%, 0)';
    }
  }

  menuBtn.addEventListener('click', () => (drawerOpen ? closeDrawer() : openDrawer()));
  drawerClose.addEventListener('click', closeDrawer);
  brandBtn.addEventListener('click', () => navigateTo('categories'));
  bookTopBtn.addEventListener('click', () => navigateTo('booking'));

  // --- Shared Bottom Sliding Filter Pill Bar (Gallery View) ---
  const filterBar = document.createElement('nav');
  filterBar.className = 'orvel-filter-bar';
  filterBar.setAttribute('aria-label', 'Quick style filter');
  const filterPill = document.createElement('div');
  filterPill.className = 'orvel-filter-pill';
  filterPill.setAttribute('aria-hidden', 'true');
  filterBar.appendChild(filterPill);

  const filterKeys: FilterFamily[] = ['bridal', 'all', 'arabic'];
  const filterBtns: Record<FilterFamily, HTMLButtonElement> = {} as Record<FilterFamily, HTMLButtonElement>;
  filterKeys.forEach((key) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'orvel-filter-btn';
    b.textContent = key === 'all' ? 'ALL' : key.toUpperCase();
    b.setAttribute('aria-pressed', key === 'all' ? 'true' : 'false');
    filterBar.appendChild(b);
    filterBtns[key] = b;
  });
  app.appendChild(filterBar);

  // --- View 1: Home + Categories DOM ---
  const homeHero = document.createElement('div');
  homeHero.className = 'orvel-home-hero';
  const homeTitle = document.createElement('h1');
  homeTitle.className = 'orvel-home-title';
  homeTitle.textContent = 'THE ART OF MEHENDI';
  const homeSub = document.createElement('p');
  homeSub.className = 'orvel-home-subtitle';
  homeSub.textContent = '"EVERY DESIGN TELLS A STORY. EVERY DETAIL MAKES A MEMORY."';
  homeHero.appendChild(homeTitle);
  homeHero.appendChild(homeSub);
  viewCategories.appendChild(homeHero);

  const catOvalsLayer = document.createElement('div');
  catOvalsLayer.className = 'orvel-cat-ovals';
  viewCategories.appendChild(catOvalsLayer);

  const catWordsLayer = document.createElement('div');
  catWordsLayer.className = 'orvel-cat-words';
  viewCategories.appendChild(catWordsLayer);

  const catWordWraps: HTMLDivElement[] = [];
  const catWordBtns: HTMLButtonElement[] = [];
  CATEGORIES.forEach((cat, idx) => {
    const wrap = document.createElement('div');
    wrap.className = 'orvel-cat-word-wrap';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'orvel-cat-word';
    btn.textContent = cat.word;
    btn.setAttribute('aria-current', idx === activeCatIndex ? 'true' : 'false');
    wrap.appendChild(btn);
    catWordsLayer.appendChild(wrap);
    catWordWraps.push(wrap);
    catWordBtns.push(btn);
  });

  const homeFooterCta = document.createElement('div');
  homeFooterCta.className = 'orvel-home-footer-cta';
  const homeIntro = document.createElement('p');
  homeIntro.className = 'orvel-home-intro';
  homeIntro.textContent =
    'CREATING BEAUTIFUL, INTRICATE AND TIMELESS MEHENDI DESIGNS FOR YOUR MOST SPECIAL MOMENTS.';
  const homeCtaRow = document.createElement('div');
  homeCtaRow.className = 'orvel-cta-row';
  const exploreBtn = document.createElement('button');
  exploreBtn.type = 'button';
  exploreBtn.className = 'orvel-pill-primary';
  exploreBtn.textContent = 'EXPLORE GALLERY';
  exploreBtn.addEventListener('click', () => navigateTo('products'));
  const homeBookBtn = document.createElement('button');
  homeBookBtn.type = 'button';
  homeBookBtn.className = 'orvel-pill-outline';
  homeBookBtn.textContent = 'BOOK YOUR APPOINTMENT';
  homeBookBtn.addEventListener('click', () => navigateTo('booking'));
  homeCtaRow.appendChild(exploreBtn);
  homeCtaRow.appendChild(homeBookBtn);
  homeFooterCta.appendChild(homeIntro);
  homeFooterCta.appendChild(homeCtaRow);
  viewCategories.appendChild(homeFooterCta);

  const makeOval = (
    designId: number,
    opts: {
      showLabel?: boolean;
      showFamily?: boolean;
      alwaysShowName?: boolean;
      onClick?: (oval: OvalNode) => void;
    } = {}
  ) => {
    return new OvalNode({
      design: findDesign(designId),
      showLabel: opts.showLabel,
      showFamily: opts.showFamily,
      alwaysShowName: opts.alwaysShowName,
      isTouchMode: isTouchDevice,
      onTouchReveal: (oval) => {
        if (activeTouchOval && activeTouchOval !== oval) {
          activeTouchOval.setRevealed(false);
        }
        activeTouchOval = oval;
      },
      onClick: (oval) => {
        opts.onClick?.(oval);
      },
    });
  };

  let catLeftOval = makeOval(CATEGORIES[activeCatIndex].left, {
    onClick: () => openProductFromCurrent(catLeftOval.design.id),
  });
  let catRightOval = makeOval(CATEGORIES[activeCatIndex].right, {
    onClick: () => openProductFromCurrent(catRightOval.design.id),
  });
  let catLeftIncoming: OvalNode | null = null;
  let catRightIncoming: OvalNode | null = null;
  catOvalsLayer.appendChild(catLeftOval.el);
  catOvalsLayer.appendChild(catRightOval.el);

  // --- View 2: Gallery (Products) DOM ---
  const prodHeader = document.createElement('div');
  prodHeader.className = 'orvel-prod-header';

  const prodTitleMask = document.createElement('div');
  prodTitleMask.className = 'orvel-prod-title-mask';
  const prodTitleEl = document.createElement('div');
  prodTitleEl.className = 'orvel-prod-title';
  prodTitleMask.appendChild(prodTitleEl);
  prodHeader.appendChild(prodTitleMask);

  const subFiltersEl = document.createElement('div');
  subFiltersEl.className = 'orvel-subfilters';
  subFiltersEl.setAttribute('role', 'group');
  subFiltersEl.setAttribute('aria-label', 'Gallery category filters');
  prodHeader.appendChild(subFiltersEl);

  viewProducts.appendChild(prodHeader);

  const gridScroll = document.createElement('div');
  gridScroll.className = 'orvel-grid-scroll orvel-scroll';
  const gridCanvas = document.createElement('div');
  gridCanvas.className = 'orvel-grid-canvas';
  gridScroll.appendChild(gridCanvas);
  viewProducts.appendChild(gridScroll);

  let gridOvals: OvalNode[] = [];
  let gridDesignIds: number[] = [];
  let gridRects: GridRect[] = [];
  let gridScrollTarget = 0;
  let gridScrollCur = 0;
  let gridScrollRaf: number | null = null;
  let gridScrollLastT = 0;
  let gridFilterRaf: number | null = null;
  let gridExitNodes: OvalNode[] = [];

  // --- View 3: Design Detail (Product) DOM ---
  const pathBar = document.createElement('div');
  pathBar.className = 'orvel-path-bar';
  const pathBtn = document.createElement('button');
  pathBtn.type = 'button';
  pathBtn.className = 'orvel-path-btn';
  pathBar.appendChild(pathBtn);
  viewProduct.appendChild(pathBar);

  const detailScroll = document.createElement('div');
  detailScroll.className = 'orvel-detail-scroll orvel-scroll';
  viewProduct.appendChild(detailScroll);

  const detailInner = document.createElement('div');
  detailInner.style.position = 'relative';
  detailInner.style.width = '100%';
  detailScroll.appendChild(detailInner);

  const detailOvalHolder = document.createElement('div');
  detailOvalHolder.style.pointerEvents = 'none';
  const detailOval = makeOval(activeDesignId, {
    showLabel: false,
    showFamily: false,
    alwaysShowName: true,
  });
  detailOval.btn.tabIndex = -1;
  detailOval.btn.style.pointerEvents = 'none';
  detailOvalHolder.appendChild(detailOval.el);
  viewProduct.appendChild(detailOvalHolder);

  const detailCol = document.createElement('div');
  detailCol.className = 'orvel-detail-col';

  const rowTitleBook = document.createElement('div');
  rowTitleBook.className = 'orvel-detail-row';
  const detailCatHeading = document.createElement('div');
  detailCatHeading.className = 'orvel-detail-price orvel-detail-swap';
  const bookDesignBtn = document.createElement('button');
  bookDesignBtn.type = 'button';
  bookDesignBtn.className = 'orvel-add-btn';
  bookDesignBtn.textContent = 'BOOK THIS DESIGN';
  bookDesignBtn.addEventListener('click', () => {
    if (isTransitioning) return;
    bookingView.setPreferredDesign(findDesign(activeDesignId).name);
    navigateTo('booking');
  });
  rowTitleBook.appendChild(detailCatHeading);
  rowTitleBook.appendChild(bookDesignBtn);

  const rule1 = document.createElement('div');
  rule1.className = 'orvel-detail-rule';

  const placementBlock = document.createElement('div');
  const placementLabel = document.createElement('div');
  placementLabel.className = 'orvel-detail-heading';
  placementLabel.textContent = 'CATEGORY & PLACEMENT';
  const placementList = document.createElement('div');
  placementList.className = 'orvel-notes-list orvel-detail-swap';
  placementBlock.appendChild(placementLabel);
  placementBlock.appendChild(placementList);

  const rule2 = document.createElement('div');
  rule2.className = 'orvel-detail-rule';

  const descBlock = document.createElement('div');
  const descHeading = document.createElement('div');
  descHeading.className = 'orvel-detail-heading';
  descHeading.textContent = 'DESCRIPTION';
  const copyEl = document.createElement('div');
  copyEl.className = 'orvel-detail-copy orvel-detail-swap';
  descBlock.appendChild(descHeading);
  descBlock.appendChild(copyEl);

  // Customers never see gallery delete/admin controls

  const miniOvalsRow = document.createElement('div');
  miniOvalsRow.className = 'orvel-mini-ovals';
  miniOvalsRow.setAttribute('role', 'group');
  miniOvalsRow.setAttribute('aria-label', 'Switch Mehendi design');
  const miniOvalBtns: HTMLButtonElement[] = SMALL_OVAL_IDS.map((did) => {
    const design = findDesign(did);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'orvel-mini-oval-btn';
    b.setAttribute('aria-label', design.name);
    b.setAttribute('aria-pressed', did === activeDesignId ? 'true' : 'false');
    const inner = document.createElement('div');
    inner.className = 'orvel-mini-oval-inner';
    const photo = document.createElement('div');
    photo.className = 'orvel-mini-oval-photo';
    photo.style.backgroundImage = `url("${design.frontUrl}")`;
    photo.style.transform = `translate(${design.x * 100}%, ${design.y * 100}%) scale(${design.zoom * 1.12})`;
    inner.appendChild(photo);
    b.appendChild(inner);
    b.addEventListener('click', () => {
      if (isTransitioning || did === activeDesignId) return;
      switchDesignInDetail(did);
    });
    miniOvalsRow.appendChild(b);
    return b;
  });

  const craftBlock = document.createElement('div');
  const craftHeading = document.createElement('div');
  craftHeading.className = 'orvel-detail-heading';
  craftHeading.textContent = 'NATURAL ARTISTRY';
  const craftText = document.createElement('div');
  craftText.className = 'orvel-detail-info';
  craftText.textContent = 'CRAFTED WITH FINE, FRESHLY SIFTED NATURAL HENNA FOR A RICH, DEEP MAHOGANY STAIN.';
  craftBlock.appendChild(craftHeading);
  craftBlock.appendChild(craftText);

  const apptBlock = document.createElement('div');
  const apptHeading = document.createElement('div');
  apptHeading.className = 'orvel-detail-heading';
  apptHeading.textContent = 'AHMEDABAD & GUJARAT';
  const apptText = document.createElement('div');
  apptText.className = 'orvel-detail-info';
  apptText.textContent = 'AVAILABLE FOR BRIDAL, ENGAGEMENT & FESTIVE BOOKINGS. SARKHEJ, AHMEDABAD.';
  apptBlock.appendChild(apptHeading);
  apptBlock.appendChild(apptText);

  detailCol.appendChild(rowTitleBook);
  detailCol.appendChild(rule1);
  detailCol.appendChild(placementBlock);
  detailCol.appendChild(rule2);
  detailCol.appendChild(descBlock);
  detailCol.appendChild(miniOvalsRow);
  detailCol.appendChild(craftBlock);
  detailCol.appendChild(apptBlock);
  detailInner.appendChild(detailCol);

  // --- Hairline Helper ---
  function setHairline(y: number, gap: number, opacity = 1) {
    hairlineY = y;
    hairlineGap = Math.max(0, gap);
    const totalW = Math.max(0, metrics.W - 2 * metrics.hairlineInset);
    const halfW = totalW / 2;
    const segW = Math.max(0, (totalW - hairlineGap) / 2);
    const scale = halfW > 0 ? segW / halfW : 0;

    segLeft.style.left = `${metrics.hairlineInset}px`;
    segLeft.style.width = `${halfW}px`;
    segLeft.style.transform = `translate3d(0, ${y}px, 0) scaleX(${scale})`;
    segLeft.style.opacity = String(opacity);

    segRight.style.right = `${metrics.hairlineInset}px`;
    segRight.style.width = `${halfW}px`;
    segRight.style.transform = `translate3d(0, ${y}px, 0) scaleX(${scale})`;
    segRight.style.opacity = String(opacity);
  }

  function measureCategoryWordWidths() {
    CATEGORIES.forEach((_, idx) => {
      const btn = catWordBtns[idx];
      const textNode = btn.firstChild;
      if (textNode && textNode.nodeType === Node.TEXT_NODE) {
        const range = document.createRange();
        range.selectNodeContents(textNode);
        const rect = range.getBoundingClientRect();
        if (rect.width > 10) {
          wordWidths[idx] = rect.width;
          return;
        }
      }
      wordWidths[idx] = btn.getBoundingClientRect().width || 320;
    });
  }

  function getCategoryGap(idx: number): number {
    return wordWidths[idx] + 0.6 * metrics.catWordSize;
  }

  // --- Navbar & Filter Layout ---
  function layoutNavbar() {
    const m = metrics;
    const isDesktopNav = m.W >= 1040;
    const navH = m.navY + m.navFontSize + 20;
    navbar.style.height = `${navH}px`;

    // Solid backdrop on scrollable editorial views so text scrolls cleanly underneath
    const needsBackdrop = currentView === 'booking' || currentView === 'reviews' || currentView === 'about' || currentView === 'contact';
    navBackdrop.style.opacity = needsBackdrop ? '1' : '0';

    brandBtn.style.left = `${m.sideMargin}px`;
    brandBtn.style.right = 'auto';
    brandBtn.style.top = `${m.navY}px`;
    brandBtn.style.fontSize = `${isDesktopNav ? Math.max(12, Math.min(15, 16 * m.u)) : Math.max(11, Math.min(14, m.navFontSize))}px`;
    brandBtn.style.letterSpacing = m.W < 420 ? '0.14em' : '0.24em';

    if (isDesktopNav) {
      navLinksWrap.style.display = 'flex';
      navLinksWrap.style.right = `${m.navRight}px`;
      navLinksWrap.style.top = `${m.navY}px`;
      navLinksWrap.style.gap = `${m.navGap}px`;
      desktopNavBtns.forEach(({ target, btn }) => {
        btn.style.fontSize = `${Math.max(11, Math.min(13, 13.5 * m.u))}px`;
        btn.style.letterSpacing = '0.14em';
        const isCurrent =
          currentView === target || (currentView === 'product' && target === 'products');
        btn.setAttribute('aria-current', isCurrent ? 'page' : 'false');
      });
      menuBtn.style.display = 'none';
      bookTopBtn.style.display = 'none';
    } else {
      navLinksWrap.style.display = 'none';
      menuBtn.style.display = 'inline-flex';
      bookTopBtn.style.display = 'inline-flex';

      bookTopBtn.style.right = `${m.sideMargin}px`;
      bookTopBtn.style.top = `${m.navY}px`;
      bookTopBtn.style.fontSize = '11px';
      bookTopBtn.style.padding = m.W < 420 ? '0 12px' : '0 16px';
      bookTopBtn.style.minHeight = '30px';

      const bookW = bookTopBtn.getBoundingClientRect().width || 88;
      menuBtn.style.right = `${m.sideMargin + bookW + (m.W < 420 ? 10 : 16)}px`;
      menuBtn.style.top = `${m.navY}px`;
      menuBtn.style.fontSize = '11px';
      menuBtn.style.letterSpacing = '0.13em';
    }
  }

  function layoutFilterBar(animatePill = false) {
    const m = metrics;
    filterBar.style.bottom = `${m.filterBottomY}px`;
    filterBar.style.gap = `${m.filterGap}px`;
    filterBar.style.height = `${m.filterBtnH}px`;

    filterKeys.forEach((k) => {
      const b = filterBtns[k];
      b.style.fontSize = `${m.filterFontSize}px`;
      b.style.height = `${m.filterBtnH}px`;
      b.style.padding = `0 ${m.filterPadX}px`;
      b.style.letterSpacing = '0.13em';
      b.setAttribute('aria-pressed', k === activeFilter ? 'true' : 'false');
    });

    const activeBtn = filterBtns[activeFilter];
    const targetLeft = activeBtn.offsetLeft;
    const targetWidth = activeBtn.offsetWidth;

    if (animatePill && !prefersReducedMotion()) {
      filterPill.style.transition = `transform 0.6s ${cssBezier(CURVES.slide)}, width 0.6s ${cssBezier(CURVES.slide)}`;
    } else {
      filterPill.style.transition = 'none';
    }
    filterPill.style.transform = `translate3d(${targetLeft}px, 0, 0)`;
    filterPill.style.width = `${targetWidth}px`;
  }

  // --- Home / Categories Geometry (original oval layout & spacing preserved) ---
  function getHomeActiveY(): number {
    if (metrics.mode === 'wide') return metrics.H * 0.44;
    if (metrics.mode === 'tablet') return metrics.H * 0.46;
    return metrics.H * 0.46;
  }

  function getHomeWordStep(): number {
    if (metrics.mode === 'wide') return Math.max(40, Math.min(54, 52 * metrics.u));
    if (metrics.mode === 'tablet') return Math.max(36, Math.min(46, 42 * (metrics.W / 768)));
    return Math.max(28, Math.min(34, 32 * (metrics.W / 390)));
  }

  function getHomeWordSize(): number {
    if (metrics.mode === 'wide') {
      const maxCenterGap = Math.max(260, metrics.W - 2 * (224 * metrics.X + (366 * metrics.u) / 2 + 24));
      return Math.max(22, Math.min(44 * metrics.u, maxCenterGap / 13.5));
    }
    if (metrics.mode === 'tablet') return Math.max(19, Math.min(28, 24 * (metrics.W / 768)));
    return Math.max(16, Math.min(21, 19 * (metrics.W / 390)));
  }

  function getCategoryOvalSpecs() {
    const m = metrics;
    if (m.mode === 'wide') {
      const w = 366 * m.u;
      const h = 548 * m.u;
      return {
        w,
        h,
        left: { cx: 224 * m.X, cy: m.H * 0.485, labelPlacement: 'below' as const },
        right: { cx: 1216 * m.X, cy: m.H * 0.485, labelPlacement: 'below' as const },
      };
    }
    if (m.mode === 'tablet') {
      const s = Math.min(1, m.W / 768);
      const w = Math.round(228 * s);
      const h = Math.round(342 * s);
      return {
        w,
        h,
        left: { cx: m.W * 0.18, cy: m.H * 0.43, labelPlacement: 'below' as const },
        right: { cx: m.W * 0.82, cy: m.H * 0.56, labelPlacement: 'below' as const },
      };
    }
    // Phone: generous tall ovals clearing words and hero/buttons
    const activeY = getHomeActiveY();
    const step = getHomeWordStep();
    const ws = getHomeWordSize();
    const wordsTop = activeY - step - ws * 0.58;
    const wordsBottom = activeY + step + ws * 0.58;
    const heroBottom = m.navY + 90;
    const ctaTop = m.H - 110;
    const availTop = Math.max(92, wordsTop - 6 - heroBottom);
    const availBottom = Math.max(92, ctaTop - (wordsBottom + 6));
    const maxH = Math.min(m.W * 0.68, availTop, availBottom);
    const h = Math.max(96, maxH);
    const w = h * 0.6625;
    return {
      w,
      h,
      left: { cx: m.W * 0.28, cy: wordsTop - 6 - h / 2, labelPlacement: 'inner-right' as const },
      right: { cx: m.W * 0.72, cy: wordsBottom + 6 + h / 2, labelPlacement: 'inner-left' as const },
    };
  }

  function applyCategoryWordPositions(pos: number, stretch = 0) {
    const m = metrics;
    const activeY = getHomeActiveY();
    const step = getHomeWordStep();
    const ws = getHomeWordSize();
    CATEGORIES.forEach((_, idx) => {
      const wrap = catWordWraps[idx];
      const btn = catWordBtns[idx];
      const offset = idx - pos;
      const y = activeY + offset * step * (1 + stretch);
      wrap.style.transform = `translate(-50%, -50%) translate3d(0, ${y}px, 0)`;
      btn.style.fontSize = `${ws}px`;
      btn.setAttribute('aria-current', idx === activeCatIndex ? 'true' : 'false');

      if (m.mode === 'phone') {
        const dist = Math.abs(offset);
        if (dist <= 1.05) {
          wrap.style.opacity = '1';
          btn.style.pointerEvents = 'auto';
          btn.tabIndex = 0;
        } else if (dist < 1.8) {
          wrap.style.opacity = String(Math.max(0, 1 - (dist - 1.05) / 0.75));
          btn.style.pointerEvents = 'none';
          btn.tabIndex = -1;
        } else {
          wrap.style.opacity = '0';
          btn.style.pointerEvents = 'none';
          btn.tabIndex = -1;
        }
      } else {
        wrap.style.opacity = '1';
        btn.style.pointerEvents = 'auto';
        btn.tabIndex = 0;
      }
    });
  }

  function layoutHomeHeroAndCta() {
    const m = metrics;
    if (m.mode === 'wide') {
      homeHero.style.top = `${Math.max(58, 76 * m.u)}px`;
      homeTitle.style.fontSize = `${Math.max(24, 34 * m.u)}px`;
      homeSub.style.fontSize = '11px';
      homeFooterCta.style.bottom = `${Math.max(20, 26 * m.u)}px`;
      homeIntro.style.display = 'block';
      homeIntro.style.fontSize = '11px';
    } else if (m.mode === 'tablet') {
      homeHero.style.top = '78px';
      homeTitle.style.fontSize = '28px';
      homeSub.style.fontSize = '11px';
      homeFooterCta.style.bottom = '28px';
      homeIntro.style.display = 'block';
      homeIntro.style.fontSize = '11px';
    } else {
      homeHero.style.top = `${m.navY + 34}px`;
      homeTitle.style.fontSize = '20px';
      homeSub.style.fontSize = '11px';
      homeFooterCta.style.bottom = '20px';
      homeIntro.style.display = 'none';
    }
  }

  function layoutCategoriesImmediate() {
    const m = metrics;
    metrics.catActiveY = getHomeActiveY();
    metrics.catWordSize = getHomeWordSize();
    metrics.catWordStep = getHomeWordStep();
    layoutHomeHeroAndCta();
    applyCategoryWordPositions(activeCatIndex, 0);
    measureCategoryWordWidths();

    const spec = getCategoryOvalSpecs();
    catLeftOval.setGeometry({
      cx: spec.left.cx,
      cy: spec.left.cy,
      w: spec.w,
      h: spec.h,
      nameGap: m.ovalNameGap,
      nameFontSize: Math.max(12, Math.round(spec.w * 0.075)),
      familyFontSize: m.ovalFamilySize,
      labelFontSize: 11,
      labelOffset: m.priceOffset,
      labelPlacement: spec.left.labelPlacement,
    });
    catRightOval.setGeometry({
      cx: spec.right.cx,
      cy: spec.right.cy,
      w: spec.w,
      h: spec.h,
      nameGap: m.ovalNameGap,
      nameFontSize: Math.max(12, Math.round(spec.w * 0.075)),
      familyFontSize: m.ovalFamilySize,
      labelFontSize: 11,
      labelOffset: m.priceOffset,
      labelPlacement: spec.right.labelPlacement,
    });

    if (currentView === 'categories') {
      setHairline(getHomeActiveY(), getCategoryGap(activeCatIndex), 1);
    }
  }

  // --- Category Stepping Animation & Exact Wheel Rule (preserved verbatim) ---
  let isStepping = false;
  let stepAnimRaf: number | null = null;
  let wheelLastEventTime = 0;
  let wheelLastDir = 0;
  let wheelRecentAvg = 0;
  let wheelArmed = true;
  let wheelLastStepTime = -Infinity;
  let wheelQueuedDir = 0;
  let wheelQueueTimer: number | null = null;
  let wheelContinuousTimer: number | null = null;
  let touchStartY: number | null = null;
  let touchSwiped = false;

  function scheduleQueuedStep() {
    if (wheelQueueTimer !== null) return;
    const wait = Math.max(0, STEP_COOLDOWN_MS - (performance.now() - wheelLastStepTime));
    wheelQueueTimer = window.setTimeout(() => {
      wheelQueueTimer = null;
      if (wheelQueuedDir !== 0 && currentView === 'categories' && !isTransitioning && !isStepping) {
        const d = wheelQueuedDir;
        wheelQueuedDir = 0;
        stepCategory(d);
      }
    }, wait);
  }

  function requestCategoryStep(dir: number) {
    if (dir === 0 || currentView !== 'categories' || isTransitioning) return;
    const target = activeCatIndex + dir;
    if (target < 0 || target >= CATEGORIES.length) return;

    const now = performance.now();
    if (!isStepping && now - wheelLastStepTime >= STEP_COOLDOWN_MS) {
      stepCategory(dir);
    } else {
      wheelQueuedDir = dir;
      scheduleQueuedStep();
    }
  }

  function handleCategoriesWheel(deltaY: number) {
    if (Math.abs(deltaY) < 0.5) return;
    const now = performance.now();
    const absD = Math.abs(deltaY);
    const dir = deltaY > 0 ? 1 : -1;

    const isGap = now - wheelLastEventTime > WHEEL_GAP_MS;
    const isDirChange = dir !== wheelLastDir && wheelLastDir !== 0;

    if (isGap || isDirChange) {
      wheelArmed = true;
      wheelRecentAvg = absD;
    } else {
      if (absD < wheelRecentAvg * 0.92) {
        wheelArmed = true;
      }
      if (wheelArmed && absD > wheelRecentAvg * 1.35 && absD >= 4) {
        requestCategoryStep(dir);
        wheelArmed = false;
        wheelRecentAvg = absD;
        wheelLastEventTime = now;
        wheelLastDir = dir;
        return;
      }
      wheelRecentAvg = wheelRecentAvg * 0.72 + absD * 0.28;
    }

    wheelLastEventTime = now;
    wheelLastDir = dir;

    if (wheelArmed) {
      requestCategoryStep(dir);
      wheelArmed = false;
    } else if (absD >= 8 && now - wheelLastStepTime >= STEP_COOLDOWN_MS) {
      requestCategoryStep(dir);
    }

    if (wheelContinuousTimer !== null) window.clearTimeout(wheelContinuousTimer);
    if (absD >= 8) {
      wheelContinuousTimer = window.setTimeout(() => {
        wheelContinuousTimer = null;
        if (currentView === 'categories' && performance.now() - wheelLastEventTime < 220) {
          requestCategoryStep(dir);
        }
      }, STEP_COOLDOWN_MS);
    }
  }

  function stepCategory(dir: number, onComplete?: () => void) {
    const nextIdx = Math.max(0, Math.min(CATEGORIES.length - 1, activeCatIndex + dir));
    if (nextIdx === activeCatIndex) {
      onComplete?.();
      return;
    }

    const fromIdx = activeCatIndex;
    const fromGap = getCategoryGap(fromIdx);
    activeCatIndex = nextIdx;
    const toGap = getCategoryGap(nextIdx);
    wheelLastStepTime = performance.now();

    if (prefersReducedMotion()) {
      catLeftOval.setDesignImmediate(findDesign(CATEGORIES[nextIdx].left));
      catRightOval.setDesignImmediate(findDesign(CATEGORIES[nextIdx].right));
      layoutCategoriesImmediate();
      syncHistory(false);
      onComplete?.();
      return;
    }

    isStepping = true;
    catLeftOval.resetRevealImmediate();
    catRightOval.resetRevealImmediate();

    const spec = getCategoryOvalSpecs();
    const travelY = metrics.H * 1.22;
    const sign = dir > 0 ? 1 : -1;

    catLeftIncoming = makeOval(CATEGORIES[nextIdx].left, {
      onClick: () => openProductFromCurrent(catLeftOval.design.id),
    });
    catRightIncoming = makeOval(CATEGORIES[nextIdx].right, {
      onClick: () => openProductFromCurrent(catRightOval.design.id),
    });

    catLeftIncoming.setGeometry({
      cx: spec.left.cx,
      cy: spec.left.cy + sign * travelY,
      w: spec.w,
      h: spec.h,
      nameGap: metrics.ovalNameGap,
      nameFontSize: Math.max(12, Math.round(spec.w * 0.075)),
      familyFontSize: metrics.ovalFamilySize,
      labelFontSize: 11,
      labelOffset: metrics.priceOffset,
      labelPlacement: spec.left.labelPlacement,
    });
    catRightIncoming.setGeometry({
      cx: spec.right.cx,
      cy: spec.right.cy - sign * travelY,
      w: spec.w,
      h: spec.h,
      nameGap: metrics.ovalNameGap,
      nameFontSize: Math.max(12, Math.round(spec.w * 0.075)),
      familyFontSize: metrics.ovalFamilySize,
      labelFontSize: 11,
      labelOffset: metrics.priceOffset,
      labelPlacement: spec.right.labelPlacement,
    });
    catOvalsLayer.appendChild(catLeftIncoming.el);
    catOvalsLayer.appendChild(catRightIncoming.el);

    const startTime = performance.now();
    const wordDur = 0.66;
    const pairDelay = 0.17;
    const pairDur = 1.27;
    const totalDur = pairDelay + pairDur;

    const oldLeft = catLeftOval;
    const oldRight = catRightOval;
    const newLeft = catLeftIncoming;
    const newRight = catRightIncoming;

    const tick = (now: number) => {
      const t = (now - startTime) / 1000;

      const wx = Math.min(1, t / wordDur);
      const we = WORD_EASE(wx);
      const curPos = fromIdx + (nextIdx - fromIdx) * we;
      const stretch = wx < 1 ? 0.2 * Math.pow(Math.sin(Math.PI * Math.pow(wx, 0.93)), 1.4) : 0;
      applyCategoryWordPositions(curPos, stretch);
      setHairline(getHomeActiveY(), fromGap + (toGap - fromGap) * we, 1);

      if (t > pairDelay) {
        const px = Math.min(1, (t - pairDelay) / pairDur);
        const pe = PAIR_EASE(px);
        const leftShift = -sign * travelY * pe;
        const rightShift = sign * travelY * pe;

        oldLeft.el.style.transform = `translate3d(${spec.left.cx - spec.w / 2}px, ${spec.left.cy - spec.h / 2 + leftShift}px, 0)`;
        oldRight.el.style.transform = `translate3d(${spec.right.cx - spec.w / 2}px, ${spec.right.cy - spec.h / 2 + rightShift}px, 0)`;
        newLeft.el.style.transform = `translate3d(${spec.left.cx - spec.w / 2}px, ${spec.left.cy - spec.h / 2 + sign * travelY + leftShift}px, 0)`;
        newRight.el.style.transform = `translate3d(${spec.right.cx - spec.w / 2}px, ${spec.right.cy - spec.h / 2 - sign * travelY + rightShift}px, 0)`;
      }

      if (t < totalDur) {
        stepAnimRaf = requestAnimationFrame(tick);
      } else {
        stepAnimRaf = null;
        oldLeft.destroy();
        oldRight.destroy();
        catLeftOval = newLeft;
        catRightOval = newRight;
        catLeftIncoming = null;
        catRightIncoming = null;
        catLeftOval.el.style.transform = `translate3d(${spec.left.cx - spec.w / 2}px, ${spec.left.cy - spec.h / 2}px, 0)`;
        catRightOval.el.style.transform = `translate3d(${spec.right.cx - spec.w / 2}px, ${spec.right.cy - spec.h / 2}px, 0)`;
        isStepping = false;
        syncHistory(false);

        if (pendingOpenAfterStep) {
          pendingOpenAfterStep = false;
          transitionCategoriesToProducts(activeCatIndex, CATEGORIES[activeCatIndex].familyFilter, CATEGORIES[activeCatIndex].galleryTag);
          return;
        }
        onComplete?.();
        if (wheelQueuedDir !== 0) {
          scheduleQueuedStep();
        } else if (pendingResize) {
          pendingResize = false;
          applyResize();
        }
      }
    };

    stepAnimRaf = requestAnimationFrame(tick);
  }

  // --- View 2: Gallery (Products) Helpers ---
  function getFilteredDesignIds(): number[] {
    const all = getAllDesigns();
    const ordered = getOrderedDesignIds(activeCatIndex, all);
    if (activeTag !== 'ALL DESIGNS') {
      return ordered.filter((id) => findDesign(id).tags.includes(activeTag));
    }
    if (activeFilter !== 'all') {
      return ordered.filter((id) => findDesign(id).family === activeFilter);
    }
    return ordered;
  }

  function computeGridRects(count: number): { rects: GridRect[]; canvasHeight: number } {
    const m = metrics;
    const rects: GridRect[] = [];

    if (m.mode === 'wide') {
      if (count === 1) {
        const s = WIDE_SINGLE_SLOT;
        rects.push({ cx: s.x * m.X, cy: s.y * m.u - m.prodLineY, w: s.w * m.u, h: s.h * m.u, row: 0, col: 1 });
      } else if (count === 2) {
        [
          { x: 525, y: 510, w: 344, h: 480, row: 0, col: 1 },
          { x: 935, y: 455, w: 328, h: 458, row: 0, col: 2 },
        ].forEach((s) => {
          rects.push({ cx: s.x * m.X, cy: s.y * m.u - m.prodLineY, w: s.w * m.u, h: s.h * m.u, row: s.row, col: s.col });
        });
      } else {
        for (let i = 0; i < count; i++) {
          const baseSlot = WIDE_SLOTS[i % WIDE_SLOTS.length];
          const rowInPage = baseSlot.row;
          const pageOffset = Math.floor(i / WIDE_SLOTS.length) * (1880 * m.u);
          rects.push({
            cx: baseSlot.x * m.X,
            cy: baseSlot.y * m.u - m.prodLineY + rowInPage * (46 * m.u) + pageOffset,
            w: baseSlot.w * m.u,
            h: baseSlot.h * m.u,
            row: baseSlot.row + Math.floor(i / WIDE_SLOTS.length) * 3,
            col: baseSlot.col,
          });
        }
      }
      const maxBottom = rects.reduce((acc, r) => Math.max(acc, r.cy + r.h / 2 + m.priceOffset + 64), 0);
      return {
        rects,
        canvasHeight: Math.max(m.H - m.prodLineY, maxBottom + m.filterBottomY + m.filterBtnH + 80 * m.u),
      };
    }

    if (m.mode === 'tablet') {
      const cols = [0.18 * m.W, 0.5 * m.W, 0.82 * m.W];
      const ovalW = 0.275 * m.W;
      const ovalH = ovalW * 1.42;
      const rowStep = ovalH + 132;
      const startY = 86 + ovalH / 2;

      if (count === 1) {
        rects.push({ cx: m.W / 2, cy: Math.max(startY, (m.H - m.prodLineY) * 0.44), w: ovalW * 1.35, h: ovalH * 1.35, row: 0, col: 1 });
      } else {
        for (let i = 0; i < count; i++) {
          const col = i % 3;
          const row = Math.floor(i / 3);
          const colOffset = col === 1 ? ovalH * 0.36 : 0;
          rects.push({ cx: cols[col], cy: startY + row * rowStep + colOffset, w: ovalW, h: ovalH, row, col });
        }
      }
      const maxBottom = rects.reduce((acc, r) => Math.max(acc, r.cy + r.h / 2 + m.priceOffset + 64), 0);
      return { rects, canvasHeight: Math.max(m.H - m.prodLineY, maxBottom + m.filterBottomY + m.filterBtnH + 72) };
    }

    const cols = [0.26 * m.W, 0.74 * m.W];
    const ovalW = 0.42 * m.W;
    const ovalH = ovalW * 1.42;
    const rowStep = ovalH + 116;
    const startY = 76 + ovalH / 2;

    if (count === 1) {
      rects.push({ cx: m.W / 2, cy: Math.max(startY, (m.H - m.prodLineY) * 0.42), w: ovalW * 1.35, h: ovalH * 1.35, row: 0, col: 0 });
    } else {
      for (let i = 0; i < count; i++) {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const colOffset = col === 1 ? ovalH * 0.4 : 0;
        rects.push({ cx: cols[col], cy: startY + row * rowStep + colOffset, w: ovalW, h: ovalH, row, col });
      }
    }
    const maxBottom = rects.reduce((acc, r) => Math.max(acc, r.cy + r.h / 2 + m.priceOffset + 64), 0);
    return { rects, canvasHeight: Math.max(m.H - m.prodLineY, maxBottom + m.filterBottomY + m.filterBtnH + 64) };
  }

  function renderSubFilters() {
    const m = metrics;
    subFiltersEl.innerHTML = '';
    subFiltersEl.style.top = `${m.subFilterTop}px`;
    subFiltersEl.style.gap = `${m.subFilterGap}px`;

    GALLERY_FILTERS.forEach((tag) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'orvel-subfilter-btn';
      btn.style.fontSize = `${m.subFilterSize}px`;
      btn.setAttribute('aria-pressed', activeTag === tag ? 'true' : 'false');
      const label = document.createElement('span');
      label.textContent = tag;
      const line = document.createElement('span');
      line.className = 'orvel-subfilter-line';
      btn.appendChild(label);
      btn.appendChild(line);
      btn.addEventListener('click', () => {
        if (isTransitioning) return;
        activeTag = tag;
        if (tag === 'BRIDAL') activeFilter = 'bridal';
        else if (tag === 'ARABIC') activeFilter = 'arabic';
        else activeFilter = 'all';
        prodTitleEl.textContent = tag === 'ALL DESIGNS' ? 'MEHENDI GALLERY' : `${tag} DESIGNS`;
        layoutFilterBar(true);
        renderSubFilters();
        applyGridFilter(+1);
        syncHistory(false);
      });
      subFiltersEl.appendChild(btn);
    });
  }

  function layoutProductsHeader() {
    const m = metrics;
    prodHeader.style.height = `${m.subFilterTop + 44}px`;
    prodTitleMask.style.top = `${m.prodTitleY}px`;
    prodTitleMask.style.height = `${Math.ceil(m.prodTitleSize * 1.4)}px`;
    prodTitleEl.textContent = activeTag === 'ALL DESIGNS' ? 'MEHENDI GALLERY' : `${activeTag} DESIGNS`;
    prodTitleEl.style.fontSize = `${m.prodTitleSize}px`;

    gridScroll.style.top = `${m.prodLineY}px`;
    renderSubFilters();
  }

  function buildGridOvalsImmediate() {
    if (gridFilterRaf !== null) {
      cancelAnimationFrame(gridFilterRaf);
      gridFilterRaf = null;
    }
    gridExitNodes.forEach((n) => n.destroy());
    gridExitNodes = [];
    gridOvals.forEach((o) => o.destroy());
    gridOvals = [];
    gridCanvas.innerHTML = '';

    const ids = getFilteredDesignIds();
    const { rects, canvasHeight } = computeGridRects(ids.length);
    gridDesignIds = ids;
    gridRects = rects;
    gridCanvas.style.height = `${canvasHeight}px`;

    if (ids.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'orvel-empty-state';
      empty.textContent = 'NO DESIGNS MATCH THIS FILTER YET.';
      gridCanvas.appendChild(empty);
      return;
    }

    ids.forEach((did, idx) => {
      const r = rects[idx];
      const o = makeOval(did, {
        onClick: (oval) => openProductFromCurrent(oval.design.id),
      });
      o.setGeometry({
        cx: r.cx,
        cy: r.cy,
        w: r.w,
        h: r.h,
        nameGap: metrics.ovalNameGap,
        nameFontSize: Math.max(12, Math.round(r.w * 0.088)),
        familyFontSize: metrics.ovalFamilySize,
        labelFontSize: 11,
        labelOffset: metrics.priceOffset,
        labelPlacement: 'below',
      });
      gridCanvas.appendChild(o.el);
      gridOvals.push(o);
    });
  }

  function cancelGridScrollRaf() {
    if (gridScrollRaf !== null) {
      cancelAnimationFrame(gridScrollRaf);
      gridScrollRaf = null;
    }
  }

  function animateGridScrollToTop(durSec = 1.1) {
    if (gridScroll.scrollTop < 2) {
      gridScrollTarget = 0;
      gridScrollCur = 0;
      return;
    }
    if (prefersReducedMotion()) {
      gridScroll.scrollTop = 0;
      gridScrollTarget = 0;
      gridScrollCur = 0;
      return;
    }
    cancelGridScrollRaf();
    const startY = gridScroll.scrollTop;
    const startTime = performance.now();
    const tick = (now: number) => {
      const x = Math.min(1, (now - startTime) / (durSec * 1000));
      const v = startY * (1 - SLIDE_EASE(x));
      gridScroll.scrollTop = v;
      gridScrollCur = v;
      gridScrollTarget = v;
      if (x < 1) gridScrollRaf = requestAnimationFrame(tick);
      else gridScrollRaf = null;
    };
    gridScrollRaf = requestAnimationFrame(tick);
  }

  function startSmoothGridWheel(deltaY: number) {
    const maxScroll = Math.max(0, gridScroll.scrollHeight - gridScroll.clientHeight);
    gridScrollTarget = Math.max(0, Math.min(maxScroll, gridScrollTarget + deltaY));
    if (prefersReducedMotion()) {
      gridScroll.scrollTop = gridScrollTarget;
      gridScrollCur = gridScrollTarget;
      return;
    }
    if (gridScrollRaf !== null) return;
    gridScrollLastT = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - gridScrollLastT) / 1000));
      gridScrollLastT = now;
      const k = 1 - Math.exp(-dt / 0.15);
      gridScrollCur += (gridScrollTarget - gridScrollCur) * k;
      if (Math.abs(gridScrollTarget - gridScrollCur) < 0.4) {
        gridScrollCur = gridScrollTarget;
        gridScroll.scrollTop = gridScrollCur;
        gridScrollRaf = null;
      } else {
        gridScroll.scrollTop = gridScrollCur;
        gridScrollRaf = requestAnimationFrame(tick);
      }
    };
    gridScrollRaf = requestAnimationFrame(tick);
  }

  // Exact sideways filtering + halfway coin flip (preserved verbatim)
  function applyGridFilter(dir: 1 | -1) {
    const newIds = getFilteredDesignIds();
    const oldIds = gridDesignIds.slice();
    const oldOvals = gridOvals.slice();
    const oldRects = gridRects.slice();

    const { rects: newRects, canvasHeight: newCanvasH } = computeGridRects(newIds.length);
    gridDesignIds = newIds;
    gridRects = newRects;

    if (gridScroll.scrollTop > 2) animateGridScrollToTop(1.1);

    if (prefersReducedMotion() || newIds.length === 0 || oldIds.length === 0) {
      buildGridOvalsImmediate();
      return;
    }

    if (gridFilterRaf !== null) {
      cancelAnimationFrame(gridFilterRaf);
      gridFilterRaf = null;
    }
    gridExitNodes.forEach((n) => n.destroy());
    gridExitNodes = [];

    gridCanvas.style.height = `${Math.max(parseFloat(gridCanvas.style.height) || 0, newCanvasH)}px`;

    const W = metrics.W;
    const offDist = W + 380;
    const moveDur = 1.12;
    const maxStagger = 0.2;

    interface MoveTask {
      oval: OvalNode;
      fromCx: number;
      fromCy: number;
      fromW: number;
      fromH: number;
      toCx: number;
      toCy: number;
      toW: number;
      toH: number;
      delay: number;
      midShift: number;
    }

    const tasks: MoveTask[] = [];
    const nextOvals: OvalNode[] = [];
    const edgeDelay = (cx: number) => {
      const frac = dir > 0 ? 1 - Math.max(0, Math.min(1, cx / W)) : Math.max(0, Math.min(1, cx / W));
      return frac * maxStagger;
    };

    const useGroupSwap = oldIds.length <= 2 || newIds.length <= 2;

    if (useGroupSwap) {
      oldOvals.forEach((o, i) => {
        o.resetRevealImmediate();
        const r = oldRects[i];
        tasks.push({ oval: o, fromCx: r.cx, fromCy: r.cy, fromW: r.w, fromH: r.h, toCx: r.cx + dir * offDist, toCy: r.cy, toW: r.w, toH: r.h, delay: edgeDelay(r.cx), midShift: 0 });
        gridExitNodes.push(o);
      });
      newIds.forEach((did, i) => {
        const r = newRects[i];
        const o = makeOval(did, { onClick: (oval) => openProductFromCurrent(oval.design.id) });
        const startCx = r.cx - dir * offDist;
        o.setGeometry({ cx: startCx, cy: r.cy, w: r.w, h: r.h, nameGap: metrics.ovalNameGap, nameFontSize: Math.max(12, Math.round(r.w * 0.088)), familyFontSize: metrics.ovalFamilySize, labelFontSize: 11, labelOffset: metrics.priceOffset, labelPlacement: 'below' });
        gridCanvas.appendChild(o.el);
        nextOvals.push(o);
        tasks.push({ oval: o, fromCx: startCx, fromCy: r.cy, fromW: r.w, fromH: r.h, toCx: r.cx, toCy: r.cy, toW: r.w, toH: r.h, delay: edgeDelay(r.cx), midShift: 0 });
      });
    } else {
      const sharedCount = Math.min(oldOvals.length, newIds.length);
      for (let i = 0; i < sharedCount; i++) {
        const o = oldOvals[i];
        o.resetRevealImmediate();
        const fromR = oldRects[i];
        const toR = newRects[i];
        const newDesign = findDesign(newIds[i]);
        if (o.design.id !== newDesign.id) {
          o.flipToDesign(newDesign, { delaySec: 0.3, closeDurSec: 0.267, openDurSec: 0.42 });
        }
        tasks.push({
          oval: o,
          fromCx: fromR.cx,
          fromCy: fromR.cy,
          fromW: fromR.w,
          fromH: fromR.h,
          toCx: toR.cx,
          toCy: toR.cy,
          toW: toR.w,
          toH: toR.h,
          delay: edgeDelay(fromR.cx),
          midShift: dir * Math.min(W * 0.44, 480),
        });
        nextOvals.push(o);
      }
      for (let i = sharedCount; i < oldOvals.length; i++) {
        const o = oldOvals[i];
        o.resetRevealImmediate();
        const r = oldRects[i];
        tasks.push({ oval: o, fromCx: r.cx, fromCy: r.cy, fromW: r.w, fromH: r.h, toCx: r.cx + dir * offDist, toCy: r.cy, toW: r.w, toH: r.h, delay: edgeDelay(r.cx), midShift: 0 });
        gridExitNodes.push(o);
      }
      for (let i = sharedCount; i < newIds.length; i++) {
        const did = newIds[i];
        const r = newRects[i];
        const o = makeOval(did, { onClick: (oval) => openProductFromCurrent(oval.design.id) });
        const startCx = r.cx - dir * offDist;
        o.setGeometry({ cx: startCx, cy: r.cy, w: r.w, h: r.h, nameGap: metrics.ovalNameGap, nameFontSize: Math.max(12, Math.round(r.w * 0.088)), familyFontSize: metrics.ovalFamilySize, labelFontSize: 11, labelOffset: metrics.priceOffset, labelPlacement: 'below' });
        gridCanvas.appendChild(o.el);
        nextOvals.push(o);
        tasks.push({ oval: o, fromCx: startCx, fromCy: r.cy, fromW: r.w, fromH: r.h, toCx: r.cx, toCy: r.cy, toW: r.w, toH: r.h, delay: edgeDelay(r.cx), midShift: 0 });
      }
    }

    gridOvals = nextOvals;
    const startTime = performance.now();
    const totalDur = moveDur + maxStagger + 0.05;

    const tick = (now: number) => {
      const elapsed = (now - startTime) / 1000;
      tasks.forEach((task) => {
        const local = Math.max(0, Math.min(1, (elapsed - task.delay) / moveDur));
        const e = SLIDE_EASE(local);
        const w = task.fromW + (task.toW - task.fromW) * e;
        const h = task.fromH + (task.toH - task.fromH) * e;
        const arcShift = task.midShift !== 0 ? Math.sin(local * Math.PI) * task.midShift : 0;
        const cx = task.fromCx + (task.toCx - task.fromCx) * e + arcShift;
        const cy = task.fromCy + (task.toCy - task.fromCy) * e;
        task.oval.el.style.transform = `translate3d(${cx - w / 2}px, ${cy - h / 2}px, 0)`;
        if (Math.abs(task.fromW - task.toW) > 0.5 || Math.abs(task.fromH - task.toH) > 0.5) {
          task.oval.updateSizeOnly(w, h);
        }
      });

      if (elapsed < totalDur) {
        gridFilterRaf = requestAnimationFrame(tick);
      } else {
        gridFilterRaf = null;
        gridExitNodes.forEach((n) => n.destroy());
        gridExitNodes = [];
        gridOvals.forEach((o, i) => {
          const r = newRects[i];
          if (r) {
            o.setGeometry({ cx: r.cx, cy: r.cy, w: r.w, h: r.h, nameGap: metrics.ovalNameGap, nameFontSize: Math.max(12, Math.round(r.w * 0.088)), familyFontSize: metrics.ovalFamilySize, labelFontSize: 11, labelOffset: metrics.priceOffset, labelPlacement: 'below' });
          }
        });
        gridCanvas.style.height = `${newCanvasH}px`;
      }
    };

    gridFilterRaf = requestAnimationFrame(tick);
  }

  // --- View 3: Design Detail Helpers ---
  function fillDetailData(did: number) {
    const design = findDesign(did);
    pathBtn.textContent = `${design.family.toUpperCase()} * ${design.tags[0] ?? 'MEHENDI'} * GALLERY`;
    detailCatHeading.textContent = design.family.toUpperCase();

    placementList.innerHTML = '';
    design.placements.forEach((p) => {
      const s = document.createElement('span');
      s.textContent = p;
      s.style.letterSpacing = '0.14em';
      placementList.appendChild(s);
    });

    copyEl.textContent = getDesignDescription(design);

    miniOvalBtns.forEach((b, idx) => {
      b.setAttribute('aria-pressed', SMALL_OVAL_IDS[idx] === did ? 'true' : 'false');
    });
  }

  function layoutProductDetail() {
    const m = metrics;
    const design = findDesign(activeDesignId);
    fillDetailData(activeDesignId);

    if (m.mode === 'wide') {
      pathBar.style.display = 'block';
      pathBar.style.height = `${m.detailPathY + m.detailPathSize * 1.4}px`;
      pathBtn.style.left = `${m.sideMargin}px`;
      pathBtn.style.top = `${m.detailPathY}px`;
      pathBtn.style.fontSize = `${m.detailPathSize}px`;

      if (detailOvalHolder.parentElement !== viewProduct) viewProduct.appendChild(detailOvalHolder);
      detailOvalHolder.style.position = 'fixed';
      detailOvalHolder.style.left = '0';
      detailOvalHolder.style.top = '0';
      detailOvalHolder.style.width = '100%';
      detailOvalHolder.style.height = '100%';
      detailOvalHolder.style.zIndex = '24';

      const ow = 760 * m.u;
      const oh = 1140 * m.u;
      detailOval.setGeometry({
        cx: 945 * m.X,
        cy: 625 * m.u,
        w: ow,
        h: oh,
        nameGap: 24 * m.u,
        nameFontSize: Math.max(22, 58 * m.u),
        labelPlacement: 'none',
      });

      const colW = Math.max(280, 420 * m.u);
      detailCol.style.width = `${colW}px`;
      detailCol.style.marginLeft = `${m.sideMargin}px`;
      detailCol.style.paddingTop = `${132 * m.u}px`;
      detailCol.style.paddingBottom = `${96 * m.u}px`;
      detailCol.style.gap = `${28 * m.u}px`;
      detailCol.style.fontSize = `${Math.max(12, 16 * m.u)}px`;

      detailCatHeading.style.fontSize = `${Math.max(26, 44 * m.u)}px`;
      bookDesignBtn.style.height = `${Math.max(40, 48 * m.u)}px`;
      bookDesignBtn.style.padding = `0 ${Math.max(20, 28 * m.u)}px`;
      bookDesignBtn.style.fontSize = `${Math.max(11, 13 * m.u)}px`;

      placementLabel.style.fontSize = '11px';
      placementLabel.style.marginBottom = '10px';
      placementList.style.fontSize = `${Math.max(12, 14 * m.u)}px`;
      descHeading.style.fontSize = '11px';
      descHeading.style.marginBottom = '10px';

      miniOvalsRow.style.gap = `${14 * m.u}px`;
      const miniW = Math.max(44, 72 * m.u);
      const miniH = Math.max(63, 102 * m.u);
      miniOvalBtns.forEach((b) => {
        b.style.width = `${miniW}px`;
        b.style.height = `${miniH}px`;
      });

      craftHeading.style.fontSize = '12px';
      craftHeading.style.marginBottom = '8px';
      craftText.style.fontSize = '12px';
      apptHeading.style.fontSize = '12px';
      apptHeading.style.marginBottom = '8px';
      apptText.style.fontSize = '12px';
    } else {
      pathBar.style.display = 'none';
      const isTablet = m.mode === 'tablet';
      const ow = isTablet ? m.W * 0.66 : m.W * 0.78;
      const oh = ow * 1.46;
      const nameSize = isTablet ? Math.max(20, ow * 0.082) : Math.max(15, ow * 0.078);
      const nameGap = isTablet ? 16 : 13;
      const topClear = m.navY + 34 + nameSize + nameGap + 18;

      if (detailOvalHolder.parentElement !== detailInner) {
        detailInner.insertBefore(detailOvalHolder, detailCol);
      }
      detailOvalHolder.style.position = 'relative';
      detailOvalHolder.style.width = '100%';
      detailOvalHolder.style.height = `${topClear + oh + 32}px`;
      detailOvalHolder.style.zIndex = '22';

      detailOval.setGeometry({
        cx: m.W / 2,
        cy: topClear + oh / 2,
        w: ow,
        h: oh,
        nameGap,
        nameFontSize: nameSize,
        labelPlacement: 'none',
      });

      detailCol.style.width = '100%';
      detailCol.style.marginLeft = '0';
      detailCol.style.paddingLeft = `${m.sideMargin}px`;
      detailCol.style.paddingRight = `${m.sideMargin}px`;
      detailCol.style.paddingTop = '8px';
      detailCol.style.paddingBottom = '64px';
      detailCol.style.gap = '22px';
      detailCol.style.fontSize = `${m.uiFontSize}px`;

      detailCatHeading.style.fontSize = isTablet ? '34px' : '26px';
      bookDesignBtn.style.height = '42px';
      bookDesignBtn.style.padding = '0 22px';
      bookDesignBtn.style.fontSize = '12px';

      placementLabel.style.fontSize = '11px';
      placementLabel.style.marginBottom = '8px';
      placementList.style.fontSize = '13px';
      descHeading.style.fontSize = '11px';
      descHeading.style.marginBottom = '8px';

      const maxMiniRow = m.W - m.sideMargin * 2;
      const gap = isTablet ? 14 : 10;
      const miniW = Math.min(isTablet ? 64 : 54, (maxMiniRow - gap * 4) / 5);
      const miniH = miniW * (107 / 75);
      miniOvalsRow.style.gap = `${gap}px`;
      miniOvalBtns.forEach((b) => {
        b.style.width = `${miniW}px`;
        b.style.height = `${miniH}px`;
      });

      craftHeading.style.fontSize = '12px';
      craftHeading.style.marginBottom = '6px';
      craftText.style.fontSize = '12px';
      apptHeading.style.fontSize = '12px';
      apptHeading.style.marginBottom = '6px';
      apptText.style.fontSize = '12px';
    }

    detailCatHeading.style.opacity = '1';
    placementList.style.opacity = '1';
    descHeading.style.opacity = '1';
    copyEl.style.opacity = '1';
    detailOval.setDesignImmediate(design);
  }

  function switchDesignInDetail(newDid: number) {
    activeDesignId = newDid;
    const design = findDesign(newDid);
    miniOvalBtns.forEach((b, idx) => {
      b.setAttribute('aria-pressed', SMALL_OVAL_IDS[idx] === newDid ? 'true' : 'false');
    });

    if (prefersReducedMotion()) {
      detailOval.setDesignImmediate(design);
      detailOval.setNameImmediate(1);
      fillDetailData(newDid);
      syncHistory(false);
      return;
    }

    detailOval.animateName(0, 0.3, 0, ARC_EASE);
    const swapEls = [detailCatHeading, placementList, copyEl];
    swapEls.forEach((el) => {
      el.style.transition = 'opacity 0.22s ease';
      el.style.opacity = '0';
    });

    detailOval.flipToDesign(design, {
      delaySec: 0,
      closeDurSec: 0.25,
      openDurSec: 0.42,
      onSwap: () => {
        fillDetailData(newDid);
        swapEls.forEach((el) => {
          el.style.transition = 'opacity 0.3s ease';
          el.style.opacity = '1';
        });
        detailOval.animateName(1, 0.85, 0, ARC_EASE, 0);
        syncHistory(false);
      },
    });
  }

  // --- View Activation Helper ---
  function setActiveViewDOM(view: ViewName) {
    currentView = view;
    (Object.keys(viewMap) as ViewName[]).forEach((v) => {
      const el = viewMap[v];
      el.dataset.active = v === view ? 'true' : 'false';
      el.style.visibility = v === view ? 'visible' : 'hidden';
      el.style.zIndex = v === view ? (v === 'product' ? '25' : '15') : '1';
    });

    const isHairlineView = view === 'categories' || view === 'products';
    panelBg.style.zIndex = '5';
    panelBg.style.transform = 'none';
    panelBg.style.backgroundColor = 'var(--bg)';
    panelBg.style.visibility = view === 'product' ? 'hidden' : 'visible';

    hairlineLayer.style.zIndex = '10';
    hairlineLayer.style.visibility = isHairlineView ? 'visible' : 'hidden';

    // Bottom sliding filter pill shows on Gallery view only
    filterBar.style.visibility = view === 'products' ? 'visible' : 'hidden';
    filterBar.style.opacity = view === 'products' ? '1' : '0';
    filterBar.style.pointerEvents = view === 'products' ? 'auto' : 'none';

    layoutNavbar();
  }

  function finishTransition(targetView: ViewName) {
    isTransitioning = false;
    setActiveViewDOM(targetView);
    if (pendingResize) {
      pendingResize = false;
      applyResize();
    }
  }

  // Original panel move: entrance & switching between views
  function transitionPanel(targetView: Exclude<ViewName, 'product'>, isEntrance = false) {
    if (isTransitioning) return;
    isTransitioning = true;
    activeTouchOval = null;

    const targetEl = viewMap[targetView];
    const prevEl = viewMap[currentView];

    if (targetView === 'categories') {
      catLeftOval.setDesignImmediate(findDesign(CATEGORIES[activeCatIndex].left));
      catRightOval.setDesignImmediate(findDesign(CATEGORIES[activeCatIndex].right));
      layoutCategoriesImmediate();
    } else if (targetView === 'products') {
      layoutProductsHeader();
      buildGridOvalsImmediate();
      gridScroll.scrollTop = 0;
      gridScrollCur = 0;
      gridScrollTarget = 0;
      layoutFilterBar(false);
    } else if (targetView === 'booking') {
      bookingView.scrollEl.scrollTop = 0;
    } else if (targetView === 'reviews') {
      reviewsView.scrollEl.scrollTop = 0;
    } else if (targetView === 'about') {
      aboutView.scrollEl.scrollTop = 0;
    } else if (targetView === 'contact') {
      contactView.scrollEl.scrollTop = 0;
    }

    if (prefersReducedMotion()) {
      prevEl.style.visibility = 'hidden';
      targetEl.style.transform = 'none';
      finishTransition(targetView);
      return;
    }

    prevEl.style.zIndex = isEntrance ? '0' : '1';
    prevEl.style.visibility = isEntrance ? 'hidden' : 'visible';

    panelBg.style.visibility = 'visible';
    panelBg.style.zIndex = '5';
    panelBg.style.backgroundColor = 'rgb(165, 141, 128)';

    hairlineLayer.style.zIndex = '10';
    hairlineLayer.style.visibility = targetView === 'categories' || targetView === 'products' ? 'visible' : 'hidden';

    targetEl.style.zIndex = '15';
    targetEl.style.visibility = 'visible';
    targetEl.dataset.active = 'true';
    targetEl.style.backgroundColor = 'transparent';

    if (targetView === 'products') {
      filterBar.style.visibility = 'visible';
      filterBar.style.opacity = '0';
      filterBar.style.pointerEvents = 'none';
    } else {
      filterBar.style.visibility = 'hidden';
      filterBar.style.opacity = '0';
      filterBar.style.pointerEvents = 'none';
    }

    const H = metrics.H;
    const totalLineW = Math.max(0, metrics.W - 2 * metrics.hairlineInset);

    if (targetView === 'categories') setHairline(getHomeActiveY(), totalLineW, 1);
    else if (targetView === 'products') setHairline(metrics.prodLineY, 0, 0);

    const startTime = performance.now();
    const spec = targetView === 'categories' ? getCategoryOvalSpecs() : null;
    const startBg = [165, 141, 128];
    const endBg = [247, 242, 239];

    const panelDur = 0.68;
    const colorDur = 0.52;
    const wordsDur = 0.95;
    const photosDur = 1.1;
    const lineDelay = targetView === 'categories' ? 0.42 : 0.45;
    const lineDur = targetView === 'categories' ? 0.5 : 0.3;
    const filterDelay = 0.63;
    const filterDur = 0.36;
    const maxDur = Math.max(photosDur, filterDelay + filterDur, lineDelay + lineDur);
    const targetGap = targetView === 'categories' ? getCategoryGap(activeCatIndex) : 0;

    const tick = (now: number) => {
      const t = (now - startTime) / 1000;

      const px = Math.min(1, t / panelDur);
      const pe = PANEL_EASE(px);
      const panelTransform = `translate3d(0, ${(1 - pe) * H}px, 0)`;
      panelBg.style.transform = panelTransform;
      targetEl.style.transform = panelTransform;

      const cx = Math.min(1, t / colorDur);
      const r = Math.round(startBg[0] + (endBg[0] - startBg[0]) * cx);
      const g = Math.round(startBg[1] + (endBg[1] - startBg[1]) * cx);
      const b = Math.round(startBg[2] + (endBg[2] - startBg[2]) * cx);
      panelBg.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;

      const photoOpacity = 0.35 + 0.65 * cx;
      const wx = Math.min(1, t / wordsDur);
      const we = SOFT_EASE(wx);
      const phx = Math.min(1, t / photosDur);
      const phe = SOFT_EASE(phx);

      if (targetView === 'categories' && spec) {
        catWordsLayer.style.transform = `translate3d(0, ${(1 - we) * 0.41 * H}px, 0)`;
        homeHero.style.opacity = String(we);
        homeFooterCta.style.opacity = String(we);
        const leftFromY = (1 - phe) * 0.56 * H;
        const rightFromY = -(1 - phe) * 0.56 * H;
        catLeftOval.el.style.transform = `translate3d(${spec.left.cx - spec.w / 2}px, ${spec.left.cy - spec.h / 2 + leftFromY}px, 0)`;
        catRightOval.el.style.transform = `translate3d(${spec.right.cx - spec.w / 2}px, ${spec.right.cy - spec.h / 2 + rightFromY}px, 0)`;
        catLeftOval.el.style.opacity = String(photoOpacity);
        catRightOval.el.style.opacity = String(photoOpacity);
      } else if (targetView === 'products') {
        prodHeader.style.transform = `translate3d(0, ${(1 - we) * 0.41 * H}px, 0)`;
        gridScroll.style.transform = `translate3d(0, ${(1 - phe) * 0.41 * H}px, 0)`;
        gridCanvas.style.opacity = String(photoOpacity);
      }

      if (t >= lineDelay && (targetView === 'categories' || targetView === 'products')) {
        const lx = Math.min(1, (t - lineDelay) / lineDur);
        if (targetView === 'categories') {
          setHairline(getHomeActiveY(), totalLineW + (targetGap - totalLineW) * SOFT_EASE(lx), 1);
        } else {
          setHairline(metrics.prodLineY, 0, lx);
        }
      }

      if (targetView === 'products' && t >= filterDelay) {
        filterBar.style.opacity = String(Math.min(1, (t - filterDelay) / filterDur));
      }

      if (t < maxDur) {
        requestAnimationFrame(tick);
      } else {
        panelBg.style.transform = 'none';
        panelBg.style.backgroundColor = 'var(--bg)';
        targetEl.style.transform = 'none';
        catWordsLayer.style.transform = 'none';
        homeHero.style.opacity = '1';
        homeFooterCta.style.opacity = '1';
        catLeftOval.el.style.opacity = '1';
        catRightOval.el.style.opacity = '1';
        prodHeader.style.transform = 'none';
        gridScroll.style.transform = 'none';
        gridCanvas.style.opacity = '1';
        if (targetView === 'categories') {
          setHairline(getHomeActiveY(), targetGap, 1);
          layoutCategoriesImmediate();
        } else if (targetView === 'products') {
          setHairline(metrics.prodLineY, 0, 1);
          filterBar.style.opacity = '1';
          filterBar.style.pointerEvents = 'auto';
        }
        finishTransition(targetView);
      }
    };

    requestAnimationFrame(tick);
  }

  // Exact Categories -> Gallery (Products) transition (preserved verbatim)
  function transitionCategoriesToProducts(
    catIdx: number,
    filter: FilterFamily = 'all',
    tag: GalleryFilterLabel = 'ALL DESIGNS'
  ) {
    if (isTransitioning) return;
    isTransitioning = true;
    activeTouchOval = null;
    activeCatIndex = catIdx;
    activeFilter = filter;
    activeTag = tag;

    catLeftOval.resetRevealImmediate();
    catRightOval.resetRevealImmediate();

    layoutProductsHeader();
    buildGridOvalsImmediate();
    gridScroll.scrollTop = 0;
    gridScrollCur = 0;
    gridScrollTarget = 0;
    layoutFilterBar(true);

    if (prefersReducedMotion()) {
      setHairline(metrics.prodLineY, 0, 1);
      finishTransition('products');
      syncHistory(true);
      return;
    }

    const m = metrics;
    const H = m.H;
    const catSpec = getCategoryOvalSpecs();
    const startLineY = getHomeActiveY();
    const startGap = getCategoryGap(activeCatIndex);
    const targetLineY = m.prodLineY;

    panelBg.style.visibility = 'visible';
    panelBg.style.zIndex = '5';
    panelBg.style.backgroundColor = 'var(--bg)';
    hairlineLayer.style.zIndex = '10';
    hairlineLayer.style.visibility = 'visible';
    viewCategories.style.zIndex = '14';
    viewCategories.style.visibility = 'visible';
    viewProducts.style.zIndex = '16';
    viewProducts.style.visibility = 'visible';

    filterBar.style.visibility = 'visible';
    filterBar.style.opacity = '0';

    const clickedBtn = catWordBtns[activeCatIndex];
    const otherWraps = catWordWraps.filter((_, i) => i !== activeCatIndex);

    catLeftOval.el.style.visibility = 'hidden';
    catRightOval.el.style.visibility = 'hidden';

    const travelingPair = [
      { oval: gridOvals[0], fromCx: catSpec.left.cx, fromCy: catSpec.left.cy, fromW: catSpec.w, fromH: catSpec.h, toRect: gridRects[0] },
      { oval: gridOvals[1], fromCx: catSpec.right.cx, fromCy: catSpec.right.cy, fromW: catSpec.w, fromH: catSpec.h, toRect: gridRects[1] },
    ].filter((p) => p.oval && p.toRect);

    const otherOvals = gridOvals.slice(2).map((o, idx) => {
      const r = gridRects[idx + 2];
      const frac = Math.max(0, Math.min(1, r.cx / m.W));
      return { oval: o, rect: r, delay: 0.28 + frac * 0.2 };
    });

    prodTitleEl.style.transform = 'translate3d(0, 120%, 0)';
    prodTitleEl.style.opacity = '0';
    subFiltersEl.style.opacity = '0';

    travelingPair.forEach((p) => {
      p.oval.setGeometry({
        cx: p.fromCx,
        cy: p.fromCy - m.prodLineY,
        w: p.fromW,
        h: p.fromH,
        nameGap: m.ovalNameGap,
        nameFontSize: Math.max(12, Math.round(p.fromW * 0.088)),
        familyFontSize: m.ovalFamilySize,
        labelFontSize: 11,
        labelOffset: m.priceOffset,
        labelPlacement: 'below',
      });
    });

    otherOvals.forEach((o) => {
      o.oval.el.style.transform = `translate3d(${o.rect.cx - o.rect.w / 2}px, ${o.rect.cy - o.rect.h / 2 + H * 0.94}px, 0)`;
    });

    const startTime = performance.now();
    const totalDur = 1.48;

    const tick = (now: number) => {
      const t = (now - startTime) / 1000;

      if (t <= 0.14) {
        clickedBtn.style.transform = `scaleX(${1 - 0.04 * (t / 0.14)})`;
        clickedBtn.style.clipPath = 'inset(0 0% 0 0%)';
      } else if (t <= 0.4) {
        clickedBtn.style.transform = `scaleX(${0.96 + 0.085 * ((t - 0.14) / 0.26)})`;
        clickedBtn.style.clipPath = 'inset(0 0% 0 0%)';
      } else if (t < 0.53) {
        clickedBtn.style.transform = 'scaleX(1.045)';
        clickedBtn.style.clipPath = 'inset(0 0% 0 0%)';
      } else {
        const ce = GAP_CLOSE_EASE(Math.min(1, (t - 0.53) / 0.5));
        clickedBtn.style.transform = 'scaleX(1.045)';
        clickedBtn.style.clipPath = `inset(0 ${ce * 50}% 0 ${ce * 50}%)`;
      }

      const fadeOp = t < 0.14 ? 1 : Math.max(0, 1 - (t - 0.14) / 0.55);
      otherWraps.forEach((w) => (w.style.opacity = String(fadeOp)));
      homeHero.style.opacity = String(fadeOp);
      homeFooterCta.style.opacity = String(fadeOp);

      const upX = Math.max(0, Math.min(1, (t - 0.24) / 0.52));
      const curY = startLineY + (targetLineY - startLineY) * UP_EASE(upX);
      const gapX = Math.max(0, Math.min(1, (t - 0.53) / 0.5));
      setHairline(curY, startGap * (1 - GAP_CLOSE_EASE(gapX)), 1);

      const pairE = SLIDE_EASE(Math.max(0, Math.min(1, (t - 0.24) / 0.95)));
      travelingPair.forEach((p) => {
        const fromCy = p.fromCy - m.prodLineY;
        const cx = p.fromCx + (p.toRect.cx - p.fromCx) * pairE;
        const cy = fromCy + (p.toRect.cy - fromCy) * pairE;
        const w = p.fromW + (p.toRect.w - p.fromW) * pairE;
        const h = p.fromH + (p.toRect.h - p.fromH) * pairE;
        p.oval.el.style.transform = `translate3d(${cx - w / 2}px, ${cy - h / 2}px, 0)`;
        p.oval.updateSizeOnly(w, h);
      });

      otherOvals.forEach((o) => {
        const oe = RISE_EASE(Math.max(0, Math.min(1, (t - o.delay) / 1.0)));
        o.oval.el.style.transform = `translate3d(${o.rect.cx - o.rect.w / 2}px, ${o.rect.cy - o.rect.h / 2 + (1 - oe) * 0.94 * H}px, 0)`;
      });

      const titleX = Math.max(0, Math.min(1, (t - 0.62) / 0.4));
      prodTitleEl.style.opacity = String(titleX);
      prodTitleEl.style.transform = `translate3d(0, ${(1 - SOFT_EASE(titleX)) * 110}%, 0)`;
      subFiltersEl.style.opacity = String(Math.max(0, Math.min(1, (t - 0.6) / 0.3)));
      filterBar.style.opacity = String(Math.max(0, Math.min(1, (t - 0.63) / 0.36)));

      if (t < totalDur) {
        requestAnimationFrame(tick);
      } else {
        clickedBtn.style.transform = 'none';
        clickedBtn.style.clipPath = 'none';
        otherWraps.forEach((w) => (w.style.opacity = '1'));
        homeHero.style.opacity = '1';
        homeFooterCta.style.opacity = '1';
        catLeftOval.el.style.visibility = 'visible';
        catRightOval.el.style.visibility = 'visible';
        prodTitleEl.style.opacity = '1';
        prodTitleEl.style.transform = 'none';
        subFiltersEl.style.opacity = '1';
        setHairline(targetLineY, 0, 1);
        travelingPair.forEach((p) => {
          p.oval.setGeometry({
            cx: p.toRect.cx,
            cy: p.toRect.cy,
            w: p.toRect.w,
            h: p.toRect.h,
            nameGap: m.ovalNameGap,
            nameFontSize: Math.max(12, Math.round(p.toRect.w * 0.088)),
            familyFontSize: m.ovalFamilySize,
            labelFontSize: 11,
            labelOffset: m.priceOffset,
            labelPlacement: 'below',
          });
        });
        finishTransition('products');
        syncHistory(true);
      }
    };

    requestAnimationFrame(tick);
  }

  // Exact Products/Categories -> Design Detail falling hairline wipe (preserved verbatim)
  function openProductFromCurrent(designId: number) {
    if (isTransitioning) return;
    if (currentView === 'product') {
      if (designId !== activeDesignId) switchDesignInDetail(designId);
      return;
    }

    isTransitioning = true;
    activeTouchOval = null;
    activeDesignId = designId;
    detailScroll.scrollTop = 0;
    layoutProductDetail();

    if (prefersReducedMotion()) {
      detailOval.setNameImmediate(1);
      finishTransition('product');
      syncHistory(true);
      return;
    }

    const fromViewEl = viewMap[currentView];
    const startLineY = currentView === 'categories' ? getHomeActiveY() : metrics.prodLineY;
    const startLineGap = currentView === 'categories' ? getCategoryGap(activeCatIndex) : 0;
    const H = metrics.H;

    panelBg.style.zIndex = '5';
    panelBg.style.visibility = 'visible';
    fromViewEl.style.zIndex = '15';
    fromViewEl.style.visibility = 'visible';
    viewProduct.style.zIndex = '25';
    viewProduct.style.visibility = 'visible';
    viewProduct.style.clipPath = `inset(0 0 ${Math.max(0, H - startLineY)}px 0)`;
    hairlineLayer.style.visibility = 'visible';
    hairlineLayer.style.zIndex = '30';

    const ovalStartY = H * 0.6;
    detailOval.el.style.opacity = '1';
    detailOval.setNameImmediate(0);
    const baseOvalTransform = detailOval.el.style.transform;
    detailOval.el.style.transform = `${baseOvalTransform} translate3d(0, ${ovalStartY}px, 0)`;

    detailCol.style.opacity = '0';
    pathBtn.style.opacity = '0';
    pathBtn.style.transform = 'translateY(-50%) translate3d(0, 14px, 0)';

    const startTime = performance.now();
    const totalDur = 1.28;
    let nameStarted = false;

    const tick = (now: number) => {
      const t = (now - startTime) / 1000;

      const lx = Math.min(1, t / 0.94);
      const curY = startLineY + (H + 24 - startLineY) * DROP_EASE(lx);
      setHairline(curY, startLineGap * (1 - Math.min(1, t / 0.35)), 1);
      viewProduct.style.clipPath = `inset(0 0 ${Math.max(0, H - curY)}px 0)`;

      const oe = DROP_EASE(Math.min(1, t / 1.02));
      detailOval.el.style.transform = `${baseOvalTransform} translate3d(0, ${(1 - oe) * ovalStartY}px, 0)`;

      if (!nameStarted && t >= 0.3) {
        nameStarted = true;
        detailOval.animateEntryArc(0.95, 0);
      }

      detailCol.style.opacity = String(Math.max(0, Math.min(1, (t - 0.42) / 0.38)));
      const pathX = Math.max(0, Math.min(1, (t - 0.48) / 0.35));
      pathBtn.style.opacity = String(pathX);
      pathBtn.style.transform = `translateY(-50%) translate3d(0, ${(1 - SOFT_EASE(pathX)) * 14}px, 0)`;

      if (currentView === 'products') {
        const tx = Math.min(1, t / 0.34);
        prodTitleEl.style.transform = `translate3d(0, ${-tx * 120}%, 0)`;
        prodTitleEl.style.opacity = String(1 - tx);
        subFiltersEl.style.opacity = String(1 - Math.min(1, t / 0.2));
        filterBar.style.opacity = String(1 - Math.max(0, Math.min(1, (t - 0.2) / 0.35)));
      }

      if (t < totalDur) {
        requestAnimationFrame(tick);
      } else {
        viewProduct.style.clipPath = 'none';
        hairlineLayer.style.zIndex = '10';
        detailOval.el.style.transform = baseOvalTransform;
        detailCol.style.opacity = '1';
        pathBtn.style.opacity = '1';
        pathBtn.style.transform = 'translateY(-50%)';
        prodTitleEl.style.transform = 'none';
        prodTitleEl.style.opacity = '1';
        subFiltersEl.style.opacity = '1';
        filterBar.style.opacity = '0';
        finishTransition('product');
        syncHistory(true);
      }
    };

    requestAnimationFrame(tick);
  }

  // --- History ---
  function syncHistory(push: boolean) {
    const state: HistoryState = {
      view: currentView,
      cat: activeCatIndex,
      filter: activeFilter,
      tag: activeTag,
      designId: activeDesignId,
    };
    const hash =
      currentView === 'categories'
        ? '#home'
        : currentView === 'products'
          ? '#gallery'
          : currentView === 'product'
            ? `#design/${activeDesignId}`
            : `#${currentView}`;
    try {
      if (push) window.history.pushState(state, '', hash);
      else window.history.replaceState(state, '', hash);
    } catch {
      // Ignore sandbox restrictions
    }
  }

  const onPopState = (e: PopStateEvent) => {
    const st = e.state as HistoryState | null;
    if (!st || isTransitioning) return;
    activeCatIndex = Math.max(0, Math.min(CATEGORIES.length - 1, st.cat ?? START_CATEGORY_INDEX));
    activeFilter = st.filter ?? 'all';
    activeTag = st.tag ?? 'ALL DESIGNS';
    activeDesignId = st.designId ?? 0;

    if (st.view === 'product') {
      openProductFromCurrent(activeDesignId);
    } else if (st.view === 'products' && currentView === 'categories') {
      transitionCategoriesToProducts(activeCatIndex, activeFilter, activeTag);
    } else {
      transitionPanel(st.view);
    }
  };

  // --- Event Bindings ---
  pathBtn.addEventListener('click', () => {
    if (isTransitioning) return;
    transitionPanel('products');
    syncHistory(true);
  });

  filterKeys.forEach((key) => {
    filterBtns[key].addEventListener('click', () => {
      if (isTransitioning || isStepping || currentView !== 'products') return;
      const oldIdx = filterKeys.indexOf(activeFilter);
      const newIdx = filterKeys.indexOf(key);
      const dir: 1 | -1 = newIdx < oldIdx ? 1 : newIdx > oldIdx ? -1 : 1;
      activeFilter = key;
      activeTag = key === 'bridal' ? 'BRIDAL' : key === 'arabic' ? 'ARABIC' : 'ALL DESIGNS';
      prodTitleEl.textContent = activeTag === 'ALL DESIGNS' ? 'MEHENDI GALLERY' : `${activeTag} DESIGNS`;
      layoutFilterBar(true);
      renderSubFilters();
      applyGridFilter(dir);
      syncHistory(false);
    });
  });

  catWordBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      if (isTransitioning || isStepping) return;
      const cat = CATEGORIES[idx];
      if (idx === activeCatIndex) {
        transitionCategoriesToProducts(idx, cat.familyFilter, cat.galleryTag);
      } else {
        pendingOpenAfterStep = true;
        stepCategory(idx - activeCatIndex);
      }
    });
  });

  const onAppPointerDown = () => {
    if (activeTouchOval) {
      activeTouchOval.setRevealed(false);
      activeTouchOval = null;
    }
  };
  app.addEventListener('pointerdown', onAppPointerDown);

  const onWheel = (e: WheelEvent) => {
    cursor.notifyWheel();
    if (isTransitioning || drawerOpen) return;
    if (currentView === 'categories') {
      e.preventDefault();
      handleCategoriesWheel(e.deltaY);
    } else if (currentView === 'products' && !isTouchDevice()) {
      e.preventDefault();
      startSmoothGridWheel(e.deltaY);
    }
  };

  const onGridScrollNative = () => {
    if (gridScrollRaf === null) {
      gridScrollCur = gridScroll.scrollTop;
      gridScrollTarget = gridScroll.scrollTop;
    }
  };
  gridScroll.addEventListener('scroll', onGridScrollNative, { passive: true });

  const onTouchStart = (e: TouchEvent) => {
    if (currentView !== 'categories' || isTransitioning) return;
    touchStartY = e.touches[0].clientY;
    touchSwiped = false;
  };
  const onTouchMove = (e: TouchEvent) => {
    if (currentView !== 'categories' || touchStartY === null || touchSwiped || isTransitioning) return;
    const dy = touchStartY - e.touches[0].clientY;
    if (Math.abs(dy) > 36) {
      touchSwiped = true;
      requestCategoryStep(dy > 0 ? 1 : -1);
    }
  };
  const onTouchEnd = () => {
    touchStartY = null;
    touchSwiped = false;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (isTransitioning) return;
    if (e.key === 'Escape') {
      if (drawerOpen) {
        closeDrawer();
      } else if (currentView === 'product') {
        transitionPanel('products');
        syncHistory(true);
      } else if (currentView !== 'categories') {
        navigateTo('categories');
      }
      return;
    }

    if (currentView === 'categories') {
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        requestCategoryStep(1);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        requestCategoryStep(-1);
      }
    } else if (currentView === 'products') {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        startSmoothGridWheel(120);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        startSmoothGridWheel(-120);
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        startSmoothGridWheel(metrics.H * 0.8);
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        startSmoothGridWheel(-metrics.H * 0.8);
      }
    }
  };

  const applyResize = () => {
    if (destroyed) return;
    metrics = computeMetrics(window.innerWidth, window.innerHeight);
    cursor.resize(metrics.mode === 'wide' ? 44 * metrics.u : 34);
    layoutNavbar();
    layoutFilterBar(false);
    layoutCategoriesImmediate();
    layoutProductsHeader();
    if (currentView === 'products') {
      buildGridOvalsImmediate();
      setHairline(metrics.prodLineY, 0, 1);
    } else if (currentView === 'product') {
      layoutProductDetail();
    }
  };

  const onResize = () => {
    if (resizeTimer !== null) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resizeTimer = null;
      if (isTransitioning || isStepping) pendingResize = true;
      else applyResize();
    }, 60);
  };

  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', onResize);
  window.addEventListener('popstate', onPopState);
  viewCategories.addEventListener('touchstart', onTouchStart, { passive: true });
  viewCategories.addEventListener('touchmove', onTouchMove, { passive: true });
  viewCategories.addEventListener('touchend', onTouchEnd, { passive: true });

  // Initial layout
  setActiveViewDOM('categories');
  cursor.resize(metrics.mode === 'wide' ? 44 * metrics.u : 34);
  layoutNavbar();
  layoutFilterBar(false);
  layoutCategoriesImmediate();
  layoutProductsHeader();
  layoutProductDetail();
  syncHistory(false);

  // Wait for fonts & all generated Mehendi photos (max 5s), then play original panel entrance!
  const loadAssets = async () => {
    const imgPromises = Object.values(MEHENDI_MEDIA).map(
      (url) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = url;
        })
    );
    const fontPromise = document.fonts ? document.fonts.ready.then(() => undefined) : Promise.resolve();
    const timeoutPromise = new Promise<void>((resolve) => window.setTimeout(resolve, 5000));
    await Promise.race([Promise.all([...imgPromises, fontPromise]), timeoutPromise]);
    if (destroyed) return;
    measureCategoryWordWidths();
    layoutNavbar();
    layoutFilterBar(false);
    transitionPanel('categories', true);
  };

  // Fetch live gallery from server API so admin uploads/edits/deletes appear automatically
  const fetchLiveGallery = async () => {
    try {
      const resp = await fetch('/api/gallery');
      if (!resp.ok) return;
      const data = (await resp.json()) as { gallery?: GalleryApiItem[] };
      if (!Array.isArray(data.gallery) || data.gallery.length === 0 || destroyed) return;
      allDesigns = mapGalleryApiToDesigns(data.gallery);

      // Refresh visible oval imagery without breaking running animations
      if (!isStepping && !isTransitioning) {
        catLeftOval.setDesignImmediate(findDesign(CATEGORIES[activeCatIndex].left));
        catRightOval.setDesignImmediate(findDesign(CATEGORIES[activeCatIndex].right));
        if (currentView === 'products') {
          buildGridOvalsImmediate();
        } else if (currentView === 'product') {
          layoutProductDetail();
        }
      }

      // Sync quick-switch mini oval thumbnails
      miniOvalBtns.forEach((btn, idx) => {
        const d = findDesign(SMALL_OVAL_IDS[idx]);
        btn.setAttribute('aria-label', d.name);
        const photo = btn.querySelector('.orvel-mini-oval-photo') as HTMLElement | null;
        if (photo) {
          photo.style.backgroundImage = `url("${d.frontUrl}")`;
          photo.style.transform = `translate(${d.x * 100}%, ${d.y * 100}%) scale(${d.zoom * 1.12})`;
        }
      });
    } catch {
      // Keep bundled base designs if backend is temporarily unreachable
    }
  };

  void fetchLiveGallery();
  void loadAssets();

  return () => {
    destroyed = true;
    if (resizeTimer !== null) window.clearTimeout(resizeTimer);
    if (stepAnimRaf !== null) cancelAnimationFrame(stepAnimRaf);
    if (gridScrollRaf !== null) cancelAnimationFrame(gridScrollRaf);
    if (gridFilterRaf !== null) cancelAnimationFrame(gridFilterRaf);
    if (wheelQueueTimer !== null) window.clearTimeout(wheelQueueTimer);
    if (wheelContinuousTimer !== null) window.clearTimeout(wheelContinuousTimer);

    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('popstate', onPopState);
    viewCategories.removeEventListener('touchstart', onTouchStart);
    viewCategories.removeEventListener('touchmove', onTouchMove);
    viewCategories.removeEventListener('touchend', onTouchEnd);
    gridScroll.removeEventListener('scroll', onGridScrollNative);
    app.removeEventListener('pointerdown', onAppPointerDown);

    catLeftOval.destroy();
    catRightOval.destroy();
    catLeftIncoming?.destroy();
    catRightIncoming?.destroy();
    gridOvals.forEach((o) => o.destroy());
    gridExitNodes.forEach((o) => o.destroy());
    detailOval.destroy();
    bookingView.destroy();
    reviewsView.destroy();
    aboutView.destroy();
    contactView.destroy();
    cursor.destroy();
    app.remove();
  };
}
