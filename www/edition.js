/* ==========================================================================
   AuraCare Global Edition & Smart Region Auto-Detector
   Works worldwide — automatically detects country/region from timezone & locale,
   while allowing any user to switch country/city or enter custom local details.
   ========================================================================== */
(function () {
  var locked = window.AURACARE_EDITION_LOCK || '';
  var params = new URLSearchParams(window.location.search || '');
  var q = (params.get('region') || params.get('edition') || '').toUpperCase();
  var host = (window.location.hostname || '').toLowerCase();

  function detectRegionFromBrowser() {
    try {
      var tz = (Intl.DateTimeFormat().resolvedOptions().timeZone || '').toLowerCase();
      var lang = (navigator.language || '').toLowerCase();

      if (tz.indexOf('australia/') === 0) return 'AU';
      if (tz.indexOf('america/toronto') === 0 || tz.indexOf('america/vancouver') === 0 || tz.indexOf('america/montreal') === 0 || tz.indexOf('america/edmonton') === 0 || tz.indexOf('america/winnipeg') === 0 || tz.indexOf('america/halifax') === 0) return 'CA';
      if (tz.indexOf('america/sao_paulo') === 0 || tz.indexOf('america/fortaleza') === 0 || tz.indexOf('america/recife') === 0 || lang.indexOf('pt-br') === 0) return 'BR';
      if (tz.indexOf('america/') === 0 || tz.indexOf('pacific/honolulu') === 0) return 'US';
      if (tz.indexOf('europe/london') === 0 || lang === 'en-gb') return 'UK';
      if (tz.indexOf('europe/berlin') === 0 || tz.indexOf('europe/munich') === 0 || lang.indexOf('de') === 0) return 'DE';
      if (tz.indexOf('europe/paris') === 0 || lang.indexOf('fr-fr') === 0) return 'FR';
      if (tz.indexOf('europe/madrid') === 0 || lang.indexOf('es-es') === 0) return 'ES';
      if (tz.indexOf('europe/rome') === 0 || lang.indexOf('it') === 0) return 'IT';
      if (tz.indexOf('europe/amsterdam') === 0 || lang.indexOf('nl') === 0) return 'NL';
      if (tz.indexOf('asia/dubai') === 0) return 'AE';
      if (tz.indexOf('asia/riyadh') === 0) return 'SA';
      if (tz.indexOf('asia/tehran') === 0 || lang.indexOf('fa') === 0) return 'IR';
      if (tz.indexOf('europe/istanbul') === 0 || tz.indexOf('asia/istanbul') === 0 || lang.indexOf('tr') === 0) return 'TR';
      if (tz.indexOf('asia/tokyo') === 0 || lang.indexOf('ja') === 0) return 'JP';
      if (tz.indexOf('asia/kolkata') === 0 || tz.indexOf('asia/calcutta') === 0 || lang.indexOf('hi') === 0) return 'IN';
      if (tz.indexOf('pacific/auckland') === 0 || lang === 'en-nz') return 'NZ';
      if (tz.indexOf('europe/') === 0) return 'EU';
    } catch (_) {}
    return 'GLOBAL';
  }

  var detected = detectRegionFromBrowser();
  var edition = 'GLOBAL';
  if (q) edition = q === 'AUS' ? 'AU' : q === 'USA' ? 'US' : q;
  else if (locked && locked !== 'GLOBAL') edition = locked;
  else if (host.indexOf('auracare-usa') !== -1) edition = 'US';
  else if (host.indexOf('auracare-aus') !== -1) edition = 'AU';
  else edition = detected;

  window.AURACARE_DETECTED_REGION = detected;
  window.AURACARE_EDITION = edition;
})();
