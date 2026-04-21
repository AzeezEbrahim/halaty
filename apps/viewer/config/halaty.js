/** @type {AppTypes.Config} */
window.config = {
  routerBasename: '/ohif',
  extensions: [],
  modes: [],
  customizationService: {},
  showStudyList: false,
  maxNumberOfWebWorkers: 3,
  showWarningMessageForCrossOrigin: false,
  showCPUFallbackMessage: true,
  showLoadingIndicator: true,
  strictZSpacingForVolumeViewport: true,
  maxNumRequests: {
    interaction: 100,
    thumbnail: 75,
    prefetch: 25,
  },
  defaultDataSourceName: 'halaty',
  dataSources: [
    {
      namespace: '@ohif/extension-default.dataSourcesModule.dicomweb',
      sourceName: 'halaty',
      configuration: {
        friendlyName: 'Halaty',
        name: 'halaty',
        wadoUriRoot: '/api/dicomweb/wado',
        qidoRoot: '/api/dicomweb',
        wadoRoot: '/api/dicomweb',
        qidoSupportsIncludeField: false,
        supportsReject: false,
        imageRendering: 'wadouri',
        thumbnailRendering: 'wadouri',
        enableStudyLazyLoad: true,
        supportsFuzzyMatching: false,
        supportsWildcard: false,
      },
    },
  ],
};

/**
 * Single-study enforcement.
 *
 * OHIF's study browser makes a second QIDO request without StudyInstanceUID
 * (to fetch "related/prior studies" for the same patient). This intercept
 * ensures every QIDO /studies request includes the StudyInstanceUID from the
 * viewer URL, so OHIF never discovers or loads other studies.
 */
(function () {
  console.log('[Halaty] Single-study fetch interceptor active');
  var origFetch = window.fetch;
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : input instanceof Request ? input.url : '';
    if (url.indexOf('/api/dicomweb/studies') !== -1) {
      var parsed = new URL(url, window.location.origin);
      // Only intercept bare /studies QIDO (not /studies/{uid}/series etc.)
      if (parsed.pathname === '/api/dicomweb/studies' || parsed.pathname === '/api/dicomweb/studies/') {
        if (!parsed.searchParams.has('StudyInstanceUID') && !parsed.searchParams.has('StudyInstanceUIDs')) {
          // Pull the UID from the viewer URL (?StudyInstanceUIDs=...)
          var viewerParams = new URLSearchParams(window.location.search);
          var uid = viewerParams.get('StudyInstanceUIDs');
          if (uid) {
            console.log('[Halaty] Intercepted bare QIDO — injecting StudyInstanceUID:', uid);
            parsed.searchParams.set('StudyInstanceUID', uid);
            if (typeof input === 'string') {
              input = parsed.toString();
            } else if (input instanceof Request) {
              input = new Request(parsed.toString(), input);
            }
          } else {
            console.warn('[Halaty] No StudyInstanceUIDs in viewer URL — cannot filter');
          }
        }
      }
    }
    return origFetch.call(this, input, init);
  };
})();

/**
 * Auto-collapse the right side panel (Patient / Settings) on load.
 *
 * OHIF opens the right panel by default. We wait for the panel toggle
 * to appear in the DOM, then programmatically click it once to collapse.
 */
(function () {
  var clicked = false;
  var observer = new MutationObserver(function () {
    if (clicked) return;
    // The right-side toggle container has `absolute right-0`
    var toggle = document.querySelector('.absolute.right-0.top-1\\/2');
    if (toggle) {
      clicked = true;
      observer.disconnect();
      // Small delay to let OHIF finish rendering
      setTimeout(function () {
        toggle.click();
      }, 500);
    }
  });
  // Start observing once body exists
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      observer.observe(document.body, { childList: true, subtree: true });
    });
  }
  // Safety timeout — stop observing after 30s regardless
  setTimeout(function () {
    observer.disconnect();
  }, 30000);
})();

/**
 * Patch the investigational-use popup.
 *
 * 1. "OHIF Viewer is …" → "Viewer is …"
 * 2. Strip "OHIF " from "Learn more about OHIF Viewer" span
 */
(function () {
  var titlePatched = false;
  var linkPatched = false;
  var observer = new MutationObserver(function () {
    if (titlePatched && linkPatched) return;
    // Find the title: "OHIF Viewer is <span>for investigational use only</span>"
    if (!titlePatched) {
      var divs = document.querySelectorAll('div.text-white');
      for (var i = 0; i < divs.length; i++) {
        var el = divs[i];
        if (el.textContent && el.textContent.indexOf('OHIF Viewer') !== -1) {
          for (var j = 0; j < el.childNodes.length; j++) {
            var node = el.childNodes[j];
            if (node.nodeType === 3 && node.textContent.indexOf('OHIF') !== -1) {
              node.textContent = node.textContent.replace('OHIF Viewer', 'Viewer');
            }
          }
          titlePatched = true;
          break;
        }
      }
    }
    // Strip "OHIF " from "Learn more" span
    if (!linkPatched) {
      var spans = document.querySelectorAll('span');
      for (var k = 0; k < spans.length; k++) {
        if (spans[k].textContent && spans[k].textContent.indexOf('Learn more') !== -1 &&
            spans[k].textContent.indexOf('OHIF') !== -1) {
          spans[k].textContent = spans[k].textContent.replace('OHIF ', '');
          linkPatched = true;
          break;
        }
      }
    }
    if (titlePatched && linkPatched) {
      observer.disconnect();
    }
  });
  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      observer.observe(document.body, { childList: true, subtree: true });
    });
  }
  setTimeout(function () { observer.disconnect(); }, 30000);
})();

/**
 * Smooth controlled scrolling for DICOM viewport.
 *
 * Design:
 * 1. Slow scrolling = one frame at a time, responsive
 * 2. Fast scrolling = controlled, max ~25fps
 * 3. Direction changes reset immediately (no momentum carryover)
 * 4. Idle decay: accumulated delta resets after 150ms of no input
 * 5. Remainder preserved across advances for fluid fast-scroll
 */
(function () {
  var DELTA_THRESHOLD = 20;   // Accumulated px before advancing one slice
  var MIN_INTERVAL_MS = 40;   // Min ms between slice changes (~25 fps max)
  var DECAY_MS = 150;         // Reset accumulator after idle

  var accumulated = 0;
  var lastAllowed = 0;
  var lastDirection = 0;
  var decayTimer = null;

  document.addEventListener(
    'wheel',
    function (e) {
      var target = e.target;
      var isViewport =
        target &&
        (target.tagName === 'CANVAS' ||
          (target.closest && target.closest('.viewport-element')));

      if (!isViewport) return;

      var now = Date.now();
      var direction = e.deltaY > 0 ? 1 : e.deltaY < 0 ? -1 : 0;

      // Direction change: reset immediately
      if (direction !== 0 && direction !== lastDirection) {
        accumulated = 0;
        lastDirection = direction;
      }

      accumulated += e.deltaY;

      // Idle decay timer
      if (decayTimer) clearTimeout(decayTimer);
      decayTimer = setTimeout(function () {
        accumulated = 0;
        lastDirection = 0;
      }, DECAY_MS);

      if (Math.abs(accumulated) >= DELTA_THRESHOLD && now - lastAllowed >= MIN_INTERVAL_MS) {
        // Keep remainder for smoother continuous scroll
        accumulated = accumulated % DELTA_THRESHOLD;
        lastAllowed = now;
      } else {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );
})();
