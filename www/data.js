/* ==========================================================================
   AuraCare — Global Clinical Knowledge Base, Dynamic Region Presets & Starter Data
   Supports 18+ countries/regions + custom location, pharmacies, units & currency
   ========================================================================== */

(function () {
  function localDateStr(offsetDays = 0) {
    const d = new Date();
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  window.AURACARE_DATA = {
    localDateStr,

    // Global Country & Region Presets (Emergency, Pharmacies, Pet Pharmacies, Units, Currency & Budgets)
    REGIONS: {
      GLOBAL: {
        code: 'GLOBAL',
        brandTitle: 'AuraCare',
        brandSub: 'Global · Family, Senior & Pet Health',
        flag: '🌍',
        name: 'Global / International',
        currency: 'USD',
        symbol: '$',
        weightUnit: 'kg',
        glucoseUnit: 'mmol/L',
        tempUnit: '°C',
        dateLocale: 'en-GB',
        speechLocale: 'en-US',
        doctorTerm: 'Doctor',
        scriptTerm: 'Prescription # / Ref',
        refillTerm: 'Refills left',
        emergency: '112',
        poison: '',
        poisonLabel: 'Local Poison Control',
        petPoison: '',
        petPoisonLabel: 'Local Emergency Vet',
        reviewTipTitle: 'Pharmacist Medication Review',
        reviewTipDesc: 'This profile takes 5+ medicines. Ask your local pharmacist or doctor for a medication review to simplify doses.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Annual Health & Meds Budget',
        safetyNetGeneral: 1200,
        safetyNetConcession: 300,
        shortageUrl: 'https://www.drugs.com/drug-shortages/',
        shortageLabel: 'Global Shortage Directory',
        pharmacies: [
          { name: 'Google Pharmacy Prices', searchUrl: 'https://www.google.com/search?q=pharmacy+price+' },
          { name: 'Drugs.com Info & Prices', searchUrl: 'https://www.drugs.com/search.php?searchterm=' }
        ],
        petPharmacies: [
          { name: 'Google Pet Pharmacy', searchUrl: 'https://www.google.com/search?q=pet+pharmacy+price+' }
        ]
      },
      AU: {
        code: 'AU',
        brandTitle: 'AuraCare',
        brandSub: 'Australia · Family, Senior & Pet Health',
        flag: '🇦🇺',
        name: 'Australia',
        currency: 'AUD',
        symbol: 'A$',
        weightUnit: 'kg',
        glucoseUnit: 'mmol/L',
        tempUnit: '°C',
        dateLocale: 'en-AU',
        speechLocale: 'en-AU',
        doctorTerm: 'GP',
        scriptTerm: 'eScript Token / Prescription #',
        refillTerm: 'Repeats left',
        emergency: '000',
        poison: '13 11 26',
        poisonLabel: 'Poisons Info Centre',
        petPoison: '1300 869 738',
        petPoisonLabel: 'Animal Poisons Helpline',
        reviewTipTitle: 'Free Australian Pharmacist Review (HMR)',
        reviewTipDesc: 'This profile takes 5+ medicines. Ask your GP about a free Home Medicines Review (HMR) funded in Australia.',
        safetyNetEnabled: true,
        safetyNetLabel: 'PBS Safety Net',
        safetyNetGeneral: 1748.20,
        safetyNetConcession: 277.20,
        pbsGeneralCap: 25.00,
        pbsConcessionCap: 7.70,
        shortageUrl: 'https://apps.tga.gov.au/Prod/msi/search',
        shortageLabel: 'TGA Medicine Shortages',
        pharmacies: [
          { name: 'Chemist Warehouse', searchUrl: 'https://www.chemistwarehouse.com.au/search?searchtext=' },
          { name: 'Priceline Pharmacy', searchUrl: 'https://www.priceline.com.au/search?q=' },
          { name: 'TerryWhite Chemmart', searchUrl: 'https://terrywhitechemmart.com.au/search?q=' },
          { name: 'Amcal', searchUrl: 'https://www.amcal.com.au/search?q=' },
          { name: 'Blooms The Chemist', searchUrl: 'https://www.bloomsthechemist.com.au/search?q=' },
          { name: 'Google AU Price', searchUrl: 'https://www.google.com.au/search?q=pharmacy+price+australia+' }
        ],
        petPharmacies: [
          { name: 'Petbarn', searchUrl: 'https://www.petbarn.com.au/catalogsearch/result/?q=' },
          { name: 'Budget Pet Products', searchUrl: 'https://www.budgetpetproducts.com.au/search?q=' },
          { name: 'Pet Circle', searchUrl: 'https://www.petcircle.com.au/search?q=' }
        ]
      },
      US: {
        code: 'US',
        brandTitle: 'AuraCare',
        brandSub: 'USA · Family, Senior & Pet Health',
        flag: '🇺🇸',
        name: 'United States',
        currency: 'USD',
        symbol: '$',
        weightUnit: 'lbs',
        glucoseUnit: 'mg/dL',
        tempUnit: '°F',
        dateLocale: 'en-US',
        speechLocale: 'en-US',
        doctorTerm: 'PCP / Doctor',
        scriptTerm: 'Rx Number (Rx#)',
        refillTerm: 'Refills left',
        emergency: '911',
        poison: '1-800-222-1222',
        poisonLabel: 'US Poison Control',
        petPoison: '1-888-426-4435',
        petPoisonLabel: 'ASPCA Pet Poison Control',
        reviewTipTitle: 'Free Medicare MTM Pharmacist Review',
        reviewTipDesc: 'This profile takes 5+ medications. Eligible Medicare Part D members can request a free Medication Therapy Management (MTM) review.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Medicare Part D $2,000 Cap / HSA-FSA',
        safetyNetGeneral: 2000.00,
        safetyNetConcession: 500.00,
        shortageUrl: 'https://www.accessdata.fda.gov/scripts/drugshortages/',
        shortageLabel: 'FDA Drug Shortages',
        pharmacies: [
          { name: 'GoodRx Coupons', searchUrl: 'https://www.goodrx.com/search?q=' },
          { name: 'Cost Plus Drugs', searchUrl: 'https://www.google.com/search?q=site:costplusdrugs.com+' },
          { name: 'CVS Pharmacy', searchUrl: 'https://www.cvs.com/search?searchTerm=' },
          { name: 'Walgreens', searchUrl: 'https://www.walgreens.com/search/results.jsp?Ntt=' },
          { name: 'Walmart Pharmacy', searchUrl: 'https://www.walmart.com/search?q=' },
          { name: 'Amazon Pharmacy', searchUrl: 'https://www.amazon.com/s?i=amazon-pharmacy&k=' }
        ],
        petPharmacies: [
          { name: 'Chewy Pharmacy', searchUrl: 'https://www.chewy.com/s?query=' },
          { name: '1-800-PetMeds', searchUrl: 'https://www.1800petmeds.com/search?q=' },
          { name: 'Petco Rx', searchUrl: 'https://www.petco.com/shop/en/petcostore/search?query=' }
        ]
      },
      UK: {
        code: 'UK',
        brandTitle: 'AuraCare',
        brandSub: 'United Kingdom · Family, Senior & Pet Health',
        flag: '🇬🇧',
        name: 'United Kingdom',
        currency: 'GBP',
        symbol: '£',
        weightUnit: 'kg',
        glucoseUnit: 'mmol/L',
        tempUnit: '°C',
        dateLocale: 'en-GB',
        speechLocale: 'en-GB',
        doctorTerm: 'GP',
        scriptTerm: 'NHS Prescription #',
        refillTerm: 'Repeats left',
        emergency: '999',
        poison: '111',
        poisonLabel: 'NHS 111 Advice',
        petPoison: '01202 509000',
        petPoisonLabel: 'Animal PoisonLine UK',
        reviewTipTitle: 'Free NHS New Medicine / Pharmacist Review',
        reviewTipDesc: 'Taking 5+ medicines? Ask your GP or NHS pharmacist for a Structured Medication Review (SMR).',
        safetyNetEnabled: true,
        safetyNetLabel: 'NHS PPC / Annual Meds Cap',
        safetyNetGeneral: 114.50,
        safetyNetConcession: 0,
        shortageUrl: 'https://www.sps.nhs.uk/home/guidance/medicine-supply-tool/',
        shortageLabel: 'NHS Supply Tracker',
        pharmacies: [
          { name: 'Boots UK', searchUrl: 'https://www.boots.com/sitesearch?searchTerm=' },
          { name: 'Superdrug', searchUrl: 'https://www.superdrug.com/search?text=' },
          { name: 'Pharmacy2U', searchUrl: 'https://www.google.co.uk/search?q=site:pharmacy2u.co.uk+' },
          { name: 'Well Pharmacy', searchUrl: 'https://www.google.co.uk/search?q=well+pharmacy+price+' }
        ],
        petPharmacies: [
          { name: 'Pets at Home', searchUrl: 'https://www.petsathome.com/search?searchTerm=' },
          { name: 'VioVet UK', searchUrl: 'https://www.viovet.co.uk/search?q=' }
        ]
      },
      CA: {
        code: 'CA',
        brandTitle: 'AuraCare',
        brandSub: 'Canada · Family, Senior & Pet Health',
        flag: '🇨🇦',
        name: 'Canada',
        currency: 'CAD',
        symbol: 'C$',
        weightUnit: 'kg',
        glucoseUnit: 'mmol/L',
        tempUnit: '°C',
        dateLocale: 'en-CA',
        speechLocale: 'en-CA',
        doctorTerm: 'Family Doctor',
        scriptTerm: 'Rx Number',
        refillTerm: 'Refills left',
        emergency: '911',
        poison: '1-844-764-7669',
        poisonLabel: 'Poison Help Canada',
        petPoison: '1-888-426-4435',
        petPoisonLabel: 'ASPCA Pet Poison',
        reviewTipTitle: 'Provincial Pharmacist MedsCheck',
        reviewTipDesc: 'Taking 3–5+ regular medications? Many Canadian provinces fund a free pharmacist MedsCheck review.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Annual Meds Out-of-Pocket Budget',
        safetyNetGeneral: 1500,
        safetyNetConcession: 400,
        shortageUrl: 'https://www.drugshortagescanada.ca/',
        shortageLabel: 'Drug Shortages Canada',
        pharmacies: [
          { name: 'Shoppers Drug Mart', searchUrl: 'https://www.shoppersdrugmart.ca/en/search?q=' },
          { name: 'Well.ca', searchUrl: 'https://well.ca/searchresult.html?keyword=' },
          { name: 'Rexall', searchUrl: 'https://www.google.ca/search?q=site:rexall.ca+' },
          { name: 'PocketPills', searchUrl: 'https://www.google.ca/search?q=site:pocketpills.com+' }
        ],
        petPharmacies: [
          { name: 'PetSmart CA', searchUrl: 'https://www.petsmart.ca/search/?q=' },
          { name: 'Pets Drug Mart CA', searchUrl: 'https://www.petsdrugmart.ca/en/Search?q=' }
        ]
      },
      NZ: {
        code: 'NZ',
        brandTitle: 'AuraCare',
        brandSub: 'New Zealand · Family, Senior & Pet Health',
        flag: '🇳🇿',
        name: 'New Zealand',
        currency: 'NZD',
        symbol: 'NZ$',
        weightUnit: 'kg',
        glucoseUnit: 'mmol/L',
        tempUnit: '°C',
        dateLocale: 'en-NZ',
        speechLocale: 'en-NZ',
        doctorTerm: 'GP',
        scriptTerm: 'Prescription #',
        refillTerm: 'Repeats left',
        emergency: '111',
        poison: '0800 764 766',
        poisonLabel: 'National Poisons Centre',
        petPoison: '0800 869 738',
        petPoisonLabel: 'Animal Poisons Helpline NZ',
        reviewTipTitle: 'Community Pharmacist Review',
        reviewTipDesc: 'Taking 5+ medicines? Ask your GP or pharmacist about a Medicines Use Review.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Prescription Subsidy Card (20 items)',
        safetyNetGeneral: 100,
        safetyNetConcession: 0,
        shortageUrl: 'https://pharmac.govt.nz/medicine-funding-and-supply/medicine-notices/',
        shortageLabel: 'Pharmac Supply Notices',
        pharmacies: [
          { name: 'Chemist Warehouse NZ', searchUrl: 'https://www.chemistwarehouse.co.nz/search?searchtext=' },
          { name: 'Bargain Chemist', searchUrl: 'https://www.bargainchemist.co.nz/search?q=' },
          { name: 'Life Pharmacy NZ', searchUrl: 'https://www.lifepharmacy.co.nz/search?q=' }
        ],
        petPharmacies: [
          { name: 'Animates NZ', searchUrl: 'https://www.animates.co.nz/catalogsearch/result/?q=' },
          { name: 'PetDirect NZ', searchUrl: 'https://www.petdirect.co.nz/search?q=' }
        ]
      },
      DE: {
        code: 'DE',
        brandTitle: 'AuraCare',
        brandSub: 'Germany · Family, Senior & Pet Health',
        flag: '🇩🇪',
        name: 'Germany (Deutschland)',
        currency: 'EUR',
        symbol: '€',
        weightUnit: 'kg',
        glucoseUnit: 'mg/dL',
        tempUnit: '°C',
        dateLocale: 'de-DE',
        speechLocale: 'de-DE',
        doctorTerm: 'Hausarzt',
        scriptTerm: 'E-Rezept / PZN',
        refillTerm: 'Nachbestellungen',
        emergency: '112',
        poison: '+49 30 19240',
        poisonLabel: 'Giftnotruf Berlin',
        petPoison: '116 117',
        petPoisonLabel: 'Tierärztlicher Notdienst',
        reviewTipTitle: 'Kostenlose Medikationsanalyse (5+ Medikamente)',
        reviewTipDesc: 'Bei 5 oder mehr Dauermedikamenten haben Sie in Deutschland Anspruch auf eine kostenlose Medikationsanalyse in der Apotheke.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Zuzahlungsbefreiung (2% / 1% Cap)',
        safetyNetGeneral: 450,
        safetyNetConcession: 200,
        shortageUrl: 'https://anwendungen.pharmnet-bund.de/lieferengpassmeldungen/faces/public/meldungen.xhtml',
        shortageLabel: 'BfArM Lieferengpässe',
        pharmacies: [
          { name: 'DocMorris', searchUrl: 'https://www.docmorris.de/search?query=' },
          { name: 'Shop Apotheke', searchUrl: 'https://www.shop-apotheke.com/search.htm?q=' },
          { name: 'Medpex', searchUrl: 'https://www.medpex.de/search.do?q=' },
          { name: 'Medizinfuchs Preisvergleich', searchUrl: 'https://www.medizinfuchs.de/suche.html?search=' }
        ],
        petPharmacies: [
          { name: 'Zooplus DE', searchUrl: 'https://www.zooplus.de/search/results?q=' },
          { name: 'Fressnapf', searchUrl: 'https://www.fressnapf.de/search/?text=' }
        ]
      },
      FR: {
        code: 'FR',
        brandTitle: 'AuraCare',
        brandSub: 'France · Family, Senior & Pet Health',
        flag: '🇫🇷',
        name: 'France',
        currency: 'EUR',
        symbol: '€',
        weightUnit: 'kg',
        glucoseUnit: 'mg/dL',
        tempUnit: '°C',
        dateLocale: 'fr-FR',
        speechLocale: 'fr-FR',
        doctorTerm: 'Médecin traitant',
        scriptTerm: 'Ordonnance #',
        refillTerm: 'Renouvellements',
        emergency: '15',
        poison: '01 40 05 48 48',
        poisonLabel: 'Centre Antipoison',
        petPoison: '04 78 87 10 40',
        petPoisonLabel: 'CNITV Vétérinaire',
        reviewTipTitle: 'Bilan Partagé de Médication',
        reviewTipDesc: 'Avec 5+ médicaments, demandez un Bilan Partagé de Médication gratuit à votre pharmacien.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Budget Santé Annuel',
        safetyNetGeneral: 500,
        safetyNetConcession: 100,
        shortageUrl: 'https://ansm.sante.fr/disponibilites-des-produits-de-sante/medicaments',
        shortageLabel: 'ANSM Disponibilités',
        pharmacies: [
          { name: 'Newpharma FR', searchUrl: 'https://www.newpharma.fr/search-results/search.html?q=' },
          { name: 'Pharma GDD', searchUrl: 'https://www.pharma-gdd.com/fr/recherche?q=' },
          { name: 'Google Pharmacie FR', searchUrl: 'https://www.google.fr/search?q=pharmacie+prix+' }
        ],
        petPharmacies: [
          { name: 'Zooplus FR', searchUrl: 'https://www.zooplus.fr/search/results?q=' },
          { name: 'Medpets FR', searchUrl: 'https://www.medpets.fr/catalogsearch/result/?q=' }
        ]
      },
      ES: {
        code: 'ES',
        brandTitle: 'AuraCare',
        brandSub: 'Spain · Family, Senior & Pet Health',
        flag: '🇪🇸',
        name: 'Spain (España)',
        currency: 'EUR',
        symbol: '€',
        weightUnit: 'kg',
        glucoseUnit: 'mg/dL',
        tempUnit: '°C',
        dateLocale: 'es-ES',
        speechLocale: 'es-ES',
        doctorTerm: 'Médico de cabecera',
        scriptTerm: 'Receta Electrónica',
        refillTerm: 'Renovaciones',
        emergency: '112',
        poison: '915 620 420',
        poisonLabel: 'Toxicología España',
        petPoison: '',
        petPoisonLabel: 'Veterinario 24h',
        reviewTipTitle: 'Revisión Farmacéutica',
        reviewTipDesc: 'Con 5 o más medicamentos, consulta con tu farmacia para revisar posibles interacciones.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Presupuesto Anual de Farmacia',
        safetyNetGeneral: 600,
        safetyNetConcession: 150,
        shortageUrl: 'https://cima.aemps.es/cima/publico/home.html',
        shortageLabel: 'CIMA AEMPS',
        pharmacies: [
          { name: 'PromoFarma', searchUrl: 'https://www.promofarma.com/es/search?q=' },
          { name: 'DosFarma', searchUrl: 'https://www.dosfarma.com/buscar?q=' },
          { name: 'FarmaciasDirect', searchUrl: 'https://www.farmaciasdirect.es/search?q=' }
        ],
        petPharmacies: [
          { name: 'Tiendanimal', searchUrl: 'https://www.tiendanimal.es/search?q=' },
          { name: 'Kiwoko', searchUrl: 'https://www.kiwoko.com/search?q=' }
        ]
      },
      IT: {
        code: 'IT',
        brandTitle: 'AuraCare',
        brandSub: 'Italy · Family, Senior & Pet Health',
        flag: '🇮🇹',
        name: 'Italy (Italia)',
        currency: 'EUR',
        symbol: '€',
        weightUnit: 'kg',
        glucoseUnit: 'mg/dL',
        tempUnit: '°C',
        dateLocale: 'it-IT',
        speechLocale: 'it-IT',
        doctorTerm: 'Medico di base',
        scriptTerm: 'Ricetta Elettronica (NRE)',
        refillTerm: 'Rinnovi',
        emergency: '112',
        poison: '02 6610 1029',
        poisonLabel: 'Centro Antiveleni Milano',
        petPoison: '',
        petPoisonLabel: 'Pronto Soccorso Veterinario',
        reviewTipTitle: 'Revisione Farmaci in Farmacia',
        reviewTipDesc: 'Con 5+ farmaci, chiedi al farmacista un controllo delle interazioni.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Budget Farmacia Annuale',
        safetyNetGeneral: 600,
        safetyNetConcession: 150,
        shortageUrl: 'https://www.aifa.gov.it/farmaci-carenti',
        shortageLabel: 'AIFA Farmaci Carenti',
        pharmacies: [
          { name: 'eFarma', searchUrl: 'https://www.efarma.com/catalogsearch/result/?q=' },
          { name: 'Redcare IT', searchUrl: 'https://www.redcare.it/search.htm?q=' },
          { name: 'Farmaè', searchUrl: 'https://www.farmae.it/catalogsearch/result/?q=' }
        ],
        petPharmacies: [
          { name: 'Arcaplanet', searchUrl: 'https://www.arcaplanet.it/search?q=' },
          { name: 'Zooplus IT', searchUrl: 'https://www.zooplus.it/search/results?q=' }
        ]
      },
      EU: {
        code: 'EU',
        brandTitle: 'AuraCare',
        brandSub: 'Europe · Family, Senior & Pet Health',
        flag: '🇪🇺',
        name: 'Europe (EU / Euro)',
        currency: 'EUR',
        symbol: '€',
        weightUnit: 'kg',
        glucoseUnit: 'mmol/L',
        tempUnit: '°C',
        dateLocale: 'en-GB',
        speechLocale: 'en-GB',
        doctorTerm: 'Doctor / GP',
        scriptTerm: 'Prescription #',
        refillTerm: 'Refills left',
        emergency: '112',
        poison: '112',
        poisonLabel: 'EU Emergency / Poison',
        petPoison: '',
        petPoisonLabel: 'Local Emergency Vet',
        reviewTipTitle: 'Pharmacist Medication Check',
        reviewTipDesc: 'Taking 5+ medicines? Ask your local pharmacist for an interaction & dosage review.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Annual Meds Budget',
        safetyNetGeneral: 800,
        safetyNetConcession: 200,
        shortageUrl: 'https://www.ema.europa.eu/en/human-regulatory-overview/post-authorisation/medicine-shortages-availability-issues',
        shortageLabel: 'EMA Medicine Shortages',
        pharmacies: [
          { name: 'Google EU Pharmacy Price', searchUrl: 'https://www.google.com/search?q=pharmacy+price+EUR+' },
          { name: 'Shop Apotheke', searchUrl: 'https://www.shop-apotheke.com/search.htm?q=' }
        ],
        petPharmacies: [
          { name: 'Zooplus EU', searchUrl: 'https://www.zooplus.com/search/results?q=' }
        ]
      },
      IR: {
        code: 'IR',
        brandTitle: 'AuraCare',
        brandSub: 'Iran · کیف‌پول دارو و سلامت خانواده',
        flag: '🇮🇷',
        name: 'Iran (ایران)',
        currency: 'IRT',
        symbol: 'تومان ',
        weightUnit: 'kg',
        glucoseUnit: 'mg/dL',
        tempUnit: '°C',
        dateLocale: 'fa-IR',
        speechLocale: 'fa-IR',
        doctorTerm: 'پزشک معالج',
        scriptTerm: 'کد رهگیری نسخه الکترونیک',
        refillTerm: 'تکرار باقی‌مانده',
        emergency: '115',
        poison: '190',
        poisonLabel: 'اطلاع‌رسانی دارو و سموم (۱۹۰)',
        petPoison: '',
        petPoisonLabel: 'دامپزشکی شبانه‌روزی',
        reviewTipTitle: 'مشاوره رایگان داروساز',
        reviewTipDesc: 'این عضو ۵ دارو یا بیشتر مصرف می‌کند. هنگام مراجعه به داروخانه از دکتر داروساز درباره تداخل داروها سؤال کنید.',
        safetyNetEnabled: true,
        safetyNetLabel: 'بودجه سالانه دارو و درمان',
        safetyNetGeneral: 15000000,
        safetyNetConcession: 5000000,
        shortageUrl: 'https://irc.fda.gov.ir/',
        shortageLabel: 'سامانه تیتک / سازمان غذا و دارو',
        pharmacies: [
          { name: 'داروکده (Darukade)', searchUrl: 'https://www.darukade.com/search?q=' },
          { name: 'مثبت سبز (Mosbatesabz)', searchUrl: 'https://mosbatesabz.com/?s=' },
          { name: 'دارویاب (Darooyab)', searchUrl: 'https://www.google.com/search?q=site:darooyab.ir+' },
          { name: 'جستجوی قیمت در گوگل', searchUrl: 'https://www.google.com/search?q=قیمت+داروخانه+' }
        ],
        petPharmacies: [
          { name: 'جستجوی داروی پت (ایران)', searchUrl: 'https://www.google.com/search?q=خرید+دارو+حیوانات+خانگی+' }
        ]
      },
      AE: {
        code: 'AE',
        brandTitle: 'AuraCare',
        brandSub: 'UAE · Family, Senior & Pet Health',
        flag: '🇦🇪',
        name: 'United Arab Emirates',
        currency: 'AED',
        symbol: 'AED ',
        weightUnit: 'kg',
        glucoseUnit: 'mg/dL',
        tempUnit: '°C',
        dateLocale: 'en-AE',
        speechLocale: 'en-GB',
        doctorTerm: 'Doctor',
        scriptTerm: 'eRx / Prescription #',
        refillTerm: 'Refills left',
        emergency: '998',
        poison: '800 424',
        poisonLabel: 'UAE Poison & Drug Info',
        petPoison: '',
        petPoisonLabel: '24h Vet Clinic UAE',
        reviewTipTitle: 'Pharmacist Medication Check',
        reviewTipDesc: 'Taking 5+ medicines? Ask your pharmacist for a review of interactions and insurance generics.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Annual Pharmacy Budget',
        safetyNetGeneral: 3000,
        safetyNetConcession: 1000,
        shortageUrl: 'https://www.drugs.com/drug-shortages/',
        shortageLabel: 'Global Shortage Directory',
        pharmacies: [
          { name: 'Life Pharmacy UAE', searchUrl: 'https://www.lifepharmacy.com/search?q=' },
          { name: 'Aster Online', searchUrl: 'https://www.myaster.com/online-pharmacy/searchresult?text=' },
          { name: 'BinSina Pharmacy', searchUrl: 'https://www.binsina.ae/en/catalogsearch/result/?q=' },
          { name: 'Boots UAE', searchUrl: 'https://www.ae.boots.com/en/search/?q=' }
        ],
        petPharmacies: [
          { name: 'Petzone UAE', searchUrl: 'https://www.petzone.com/ae-en/catalogsearch/result/?q=' },
          { name: 'The Pet Shop UAE', searchUrl: 'https://www.dubaipetfood.com/search?q=' }
        ]
      },
      SA: {
        code: 'SA',
        brandTitle: 'AuraCare',
        brandSub: 'Saudi Arabia · Family, Senior & Pet Health',
        flag: '🇸🇦',
        name: 'Saudi Arabia (السعودية)',
        currency: 'SAR',
        symbol: 'SAR ',
        weightUnit: 'kg',
        glucoseUnit: 'mg/dL',
        tempUnit: '°C',
        dateLocale: 'ar-SA',
        speechLocale: 'ar-SA',
        doctorTerm: 'الطبيب',
        scriptTerm: 'وصفة (Wasfaty)',
        refillTerm: 'إعادة الصرف',
        emergency: '997',
        poison: '937',
        poisonLabel: 'MOH 937 Health & Poison',
        petPoison: '',
        petPoisonLabel: 'Emergency Vet',
        reviewTipTitle: 'Pharmacist Medication Review',
        reviewTipDesc: 'Taking 5+ medicines? Ask your pharmacist for a full interaction review.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Annual Pharmacy Budget',
        safetyNetGeneral: 3000,
        safetyNetConcession: 1000,
        shortageUrl: 'https://www.sfda.gov.sa/',
        shortageLabel: 'SFDA Drug Info',
        pharmacies: [
          { name: 'Nahdi Pharmacy', searchUrl: 'https://www.nahdionline.com/en/catalogsearch/result/?q=' },
          { name: 'Al-Dawaa', searchUrl: 'https://www.al-dawaa.com/english/catalogsearch/result/?q=' },
          { name: 'Whites Pharmacy', searchUrl: 'https://www.whites.net/en/search?q=' }
        ],
        petPharmacies: [
          { name: 'Google Pet Pharmacy KSA', searchUrl: 'https://www.google.com/search?q=pet+pharmacy+saudi+arabia+' }
        ]
      },
      TR: {
        code: 'TR',
        brandTitle: 'AuraCare',
        brandSub: 'Turkey · Family, Senior & Pet Health',
        flag: '🇹🇷',
        name: 'Turkey (Türkiye)',
        currency: 'TRY',
        symbol: '₺',
        weightUnit: 'kg',
        glucoseUnit: 'mg/dL',
        tempUnit: '°C',
        dateLocale: 'tr-TR',
        speechLocale: 'tr-TR',
        doctorTerm: 'Doktor',
        scriptTerm: 'e-Reçete Kodu',
        refillTerm: 'Tekrar',
        emergency: '112',
        poison: '114',
        poisonLabel: 'UZEM Zehir Danışma (114)',
        petPoison: '',
        petPoisonLabel: 'Acil Veteriner',
        reviewTipTitle: 'Eczacı İlaç Kontrolü',
        reviewTipDesc: '5 veya daha fazla ilaç kullanıyorsanız eczacınızdan etkileşim kontrolü isteyin.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Yıllık Eczane Bütçesi',
        safetyNetGeneral: 12000,
        safetyNetConcession: 4000,
        shortageUrl: 'https://www.titck.gov.tr/',
        shortageLabel: 'TİTCK İlaç Bilgi',
        pharmacies: [
          { name: 'Reçete.com', searchUrl: 'https://www.recete.com/arama?q=' },
          { name: 'Google Eczane Fiyatı', searchUrl: 'https://www.google.com.tr/search?q=eczane+fiyat+' }
        ],
        petPharmacies: [
          { name: 'Petlebi TR', searchUrl: 'https://www.petlebi.com/ara?q=' }
        ]
      },
      JP: {
        code: 'JP',
        brandTitle: 'AuraCare',
        brandSub: 'Japan · Family, Senior & Pet Health',
        flag: '🇯🇵',
        name: 'Japan (日本)',
        currency: 'JPY',
        symbol: '¥',
        weightUnit: 'kg',
        glucoseUnit: 'mg/dL',
        tempUnit: '°C',
        dateLocale: 'ja-JP',
        speechLocale: 'ja-JP',
        doctorTerm: '医師',
        scriptTerm: '処方箋番号',
        refillTerm: 'リフィル回数',
        emergency: '119',
        poison: '072-727-2499',
        poisonLabel: '中毒110番 (Osaka 24h)',
        petPoison: '',
        petPoisonLabel: '夜間動物病院',
        reviewTipTitle: '薬剤師の服薬チェック',
        reviewTipDesc: '5種類以上のお薬を服用中です。かかりつけ薬局で飲み合わせを確認しましょう。',
        safetyNetEnabled: true,
        safetyNetLabel: '医療費控除 / 年間予算',
        safetyNetGeneral: 100000,
        safetyNetConcession: 30000,
        shortageUrl: 'https://www.pmda.go.jp/',
        shortageLabel: 'PMDA 医薬品情報',
        pharmacies: [
          { name: 'Matsumoto Kiyoshi', searchUrl: 'https://www.matsukiyococokara-online.com/store/catalogsearch/result/?search_keyword=' },
          { name: 'Amazon JP Health', searchUrl: 'https://www.amazon.co.jp/s?k=' },
          { name: 'Rakuten Medicine', searchUrl: 'https://search.rakuten.co.jp/search/mall/' }
        ],
        petPharmacies: [
          { name: 'Amazon JP Pet', searchUrl: 'https://www.amazon.co.jp/s?i=pets&k=' }
        ]
      },
      IN: {
        code: 'IN',
        brandTitle: 'AuraCare',
        brandSub: 'India · Family, Senior & Pet Health',
        flag: '🇮🇳',
        name: 'India (भारत)',
        currency: 'INR',
        symbol: '₹',
        weightUnit: 'kg',
        glucoseUnit: 'mg/dL',
        tempUnit: '°C',
        dateLocale: 'en-IN',
        speechLocale: 'en-IN',
        doctorTerm: 'Doctor',
        scriptTerm: 'Prescription #',
        refillTerm: 'Refills left',
        emergency: '112',
        poison: '1800-116-117',
        poisonLabel: 'AIIMS National Poisons Info',
        petPoison: '',
        petPoisonLabel: 'Emergency Vet',
        reviewTipTitle: 'Doctor / Pharmacist Review',
        reviewTipDesc: 'Taking 5+ medicines? Review generic Jan Aushadhi equivalents and interactions with your doctor.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Annual Meds Budget',
        safetyNetGeneral: 25000,
        safetyNetConcession: 8000,
        shortageUrl: 'https://cdsco.gov.in/',
        shortageLabel: 'CDSCO Drug Info',
        pharmacies: [
          { name: 'Tata 1mg', searchUrl: 'https://www.1mg.com/search/all?name=' },
          { name: 'PharmEasy', searchUrl: 'https://pharmeasy.in/search/all?name=' },
          { name: 'Apollo Pharmacy', searchUrl: 'https://www.apollopharmacy.in/search-medicines/' },
          { name: 'Netmeds', searchUrl: 'https://www.netmeds.com/catalogsearch/result?q=' }
        ],
        petPharmacies: [
          { name: 'Supertails IN', searchUrl: 'https://supertails.com/search?q=' },
          { name: 'Heads Up For Tails', searchUrl: 'https://headsupfortails.com/search?q=' }
        ]
      },
      BR: {
        code: 'BR',
        brandTitle: 'AuraCare',
        brandSub: 'Brazil · Family, Senior & Pet Health',
        flag: '🇧🇷',
        name: 'Brazil (Brasil)',
        currency: 'BRL',
        symbol: 'R$',
        weightUnit: 'kg',
        glucoseUnit: 'mg/dL',
        tempUnit: '°C',
        dateLocale: 'pt-BR',
        speechLocale: 'pt-BR',
        doctorTerm: 'Médico',
        scriptTerm: 'Receita #',
        refillTerm: 'Renovações',
        emergency: '192',
        poison: '0800 722 6001',
        poisonLabel: 'Disque-Intoxicação (ANVISA)',
        petPoison: '',
        petPoisonLabel: 'Veterinário 24h',
        reviewTipTitle: 'Revisão Farmacêutica',
        reviewTipDesc: 'Usando 5+ medicamentos? Peça uma revisão de interações ao seu farmacêutico ou médico.',
        safetyNetEnabled: true,
        safetyNetLabel: 'Orçamento Anual de Farmácia',
        safetyNetGeneral: 2400,
        safetyNetConcession: 600,
        shortageUrl: 'https://consultas.anvisa.gov.br/',
        shortageLabel: 'ANVISA Medicamentos',
        pharmacies: [
          { name: 'Drogasil', searchUrl: 'https://www.drogasil.com.br/search?w=' },
          { name: 'Droga Raia', searchUrl: 'https://www.drogaraia.com.br/search?w=' },
          { name: 'Pague Menos', searchUrl: 'https://www.paguemenos.com.br/busca?q=' }
        ],
        petPharmacies: [
          { name: 'Petlove BR', searchUrl: 'https://www.petlove.com.br/busca?q=' },
          { name: 'Petz BR', searchUrl: 'https://www.petz.com.br/busca?q=' }
        ]
      }
    },

    // Expanded Global Medication & Supplement Reference Dictionary (All Ages: <20, <30, <50, 50+ & Pets)
    DRUG_DB: [
      {
        active: 'Amlodipine',
        brands: ['Norvasc', 'Amlo', 'Apo-Amlodipine', 'Perivasc', 'Istin'],
        category: 'Blood Pressure',
        purpose: 'Lowers high blood pressure and eases heart workload',
        purposeFa: 'کاهش فشار خون بالا و کمک به عملکرد قلب',
        instruction: 'Take once daily at the same time, with or without food.',
        instructionFa: 'روزی یک بار در ساعت ثابت، همراه یا بدون غذا مصرف شود.',
        foodRule: 'any',
        defaultUnit: 'tablet'
      },
      {
        active: 'Atorvastatin',
        brands: ['Lipitor', 'Torvast', 'Lorstat', 'Atorvachol', 'Sortis'],
        category: 'Cholesterol',
        purpose: 'Lowers LDL cholesterol to protect heart and arteries',
        purposeFa: 'کاهش کلسترول بد برای محافظت از قلب و عروق',
        instruction: 'Take once daily, ideally in the evening. Avoid large amounts of grapefruit.',
        instructionFa: 'روزی یک بار، ترجیحاً شب مصرف شود. از مصرف زیاد گریپ‌فروت خودداری کنید.',
        foodRule: 'any',
        defaultUnit: 'tablet'
      },
      {
        active: 'Metformin',
        brands: ['Diabex', 'Diaformin', 'Glucophage', 'Formet', 'Metex XR'],
        category: 'Diabetes',
        purpose: 'Controls blood sugar levels in type 2 diabetes',
        purposeFa: 'کنترل قند خون در دیابت نوع ۲',
        instruction: 'Take WITH meals to prevent stomach upset.',
        instructionFa: 'حتماً همراه با غذا مصرف شود تا معده را اذیت نکند.',
        foodRule: 'with_food',
        defaultUnit: 'tablet'
      },
      {
        active: 'Paracetamol',
        brands: ['Panadol', 'Panamax', 'Tylenol', 'Acetaminophen', 'Dafalgan', 'Calpol', 'Dolo'],
        category: 'Pain & Fever',
        purpose: 'Relieves mild-to-moderate pain and reduces fever',
        purposeFa: 'تسکین درد خفیف تا متوسط و کاهش تب',
        instruction: 'Do not exceed 4,000mg (8 x 500mg tablets) in 24 hours. Avoid double-dosing with cold/flu meds.',
        instructionFa: 'بیش از ۴ گرم (۸ قرص ۵۰۰ میلی‌گرمی) در شبانه‌روز مصرف نشود.',
        foodRule: 'any',
        defaultUnit: 'tablet',
        petToxic: ['cat', 'dog']
      },
      {
        active: 'Ibuprofen',
        brands: ['Nurofen', 'Advil', 'Brufen', 'Motrin', 'Gelofen', 'Ibuhexal'],
        category: 'Anti-inflammatory',
        purpose: 'Reduces inflammation, pain, and fever',
        purposeFa: 'کاهش التهاب، درد و تب',
        instruction: 'Take with food or milk to protect your stomach.',
        instructionFa: 'همراه با غذا یا شیر مصرف شود تا به معده آسیب نزند.',
        foodRule: 'with_food',
        defaultUnit: 'tablet',
        petToxic: ['dog', 'cat']
      },
      {
        active: 'Warfarin',
        brands: ['Coumadin', 'Marevan'],
        category: 'Blood Thinner',
        purpose: 'Prevents dangerous blood clots',
        purposeFa: 'پیشگیری از لخته شدن خطرناک خون',
        instruction: 'Take at the exact same time daily. Keep Vitamin K (leafy greens) intake consistent and monitor INR.',
        instructionFa: 'دقیقاً در ساعت ثابت روزانه مصرف شود و آزمایش INR را فراموش نکنید.',
        foodRule: 'any',
        defaultUnit: 'tablet'
      },
      {
        active: 'Aspirin',
        brands: ['Cartia', 'Astrix', 'Disprin', 'Aspro', 'Bayer Aspirin', 'ASA'],
        category: 'Heart / Blood Thinner',
        purpose: 'Low-dose protects against blood clots; higher dose relieves pain',
        purposeFa: 'دوز پایین برای پیشگیری از لخته خون و محافظت از قلب',
        instruction: 'Take with food and a full glass of water. Swallow enteric-coated tablets whole.',
        instructionFa: 'با غذا و یک لیوان آب کامل مصرف شود. قرص‌های روکش‌دار را نجوید.',
        foodRule: 'with_food',
        defaultUnit: 'tablet',
        petToxic: ['cat']
      },
      {
        active: 'Perindopril',
        brands: ['Coversyl', 'Indopril', 'Perindo', 'Apo-Perindopril'],
        category: 'Blood Pressure',
        purpose: 'ACE inhibitor for blood pressure and heart protection',
        purposeFa: 'داروی کنترل فشار خون و محافظت از قلب',
        instruction: 'Best taken in the morning BEFORE breakfast.',
        instructionFa: 'بهتر است صبح‌ها پیش از صبحانه مصرف شود.',
        foodRule: 'before_food',
        defaultUnit: 'tablet'
      },
      {
        active: 'Esomeprazole',
        brands: ['Nexium', 'Esoprazol', 'Emozul', 'Omeprazole', 'Losec', 'Prilosec'],
        category: 'Reflux / Stomach',
        purpose: 'Reduces stomach acid for reflux and heartburn',
        purposeFa: 'کاهش اسید معده برای رفلاکس و سوزش معده',
        instruction: 'Take 30–60 minutes before a meal, usually in the morning.',
        instructionFa: '۳۰ تا ۶۰ دقیقه قبل از غذا، معمولاً صبح‌ها مصرف شود.',
        foodRule: 'before_food',
        defaultUnit: 'tablet'
      },
      {
        active: 'Levothyroxine',
        brands: ['Eutroxsig', 'Oroxine', 'Synthroid', 'Eltroxin', 'L-Thyroxin', 'Levothroid'],
        category: 'Thyroid',
        purpose: 'Replaces thyroid hormone for underactive thyroid',
        purposeFa: 'تنظیم هورمون تیروئید برای کم‌کاری تیروئید',
        instruction: 'Take on an empty stomach 30–60 minutes before breakfast. Keep separate from calcium/iron by 4 hours.',
        instructionFa: 'ناشتا، ۳۰ تا ۶۰ دقیقه قبل از صبحانه مصرف شود. با کلسیم یا آهن ۴ ساعت فاصله داشته باشد.',
        foodRule: 'empty_stomach',
        defaultUnit: 'tablet'
      },
      {
        active: 'Vitamin D3',
        brands: ['Ostelin', 'Blackmores Vitamin D', 'Swisse Vitamin D', 'Nature Made D3', 'Vigantol'],
        category: 'Supplement',
        purpose: 'Supports bone strength, immunity, and calcium absorption',
        purposeFa: 'تقویت استخوان‌ها، ایمنی بدن و جذب کلسیم',
        instruction: 'Take with a meal containing healthy fats for best absorption.',
        instructionFa: 'همراه با وعده غذایی مصرف شود تا جذب بهتری داشته باشد.',
        foodRule: 'with_food',
        defaultUnit: 'capsule'
      },
      {
        active: 'Cetirizine',
        brands: ['Zyrtec', 'Zilarex', 'Reactine', 'Cetirizin'],
        category: 'Allergy / Hayfever',
        purpose: 'Non-drowsy relief for hayfever, sneezing, and itchy eyes/skin',
        purposeFa: 'درمان آلرژی فصلی، عطسه و خارش',
        instruction: 'Take 1 tablet daily, with or without food. Evening dosing helps if mild drowsiness occurs.',
        instructionFa: 'روزی ۱ عدد همراه یا بدون غذا (ترجیحاً شب در صورت خواب‌آلودگی خفیف).',
        foodRule: 'any',
        defaultUnit: 'tablet'
      },
      {
        active: 'Isotretinoin',
        brands: ['Roaccutane', 'Accutane', 'Oratane', 'Claravis'],
        category: 'Dermatology / Acne',
        purpose: 'Prescription treatment for severe or persistent acne',
        purposeFa: 'درمان تخصصی آکنه شدید و مقاوم',
        instruction: 'Always take WITH a main meal for proper absorption. Use lip balm & SPF daily.',
        instructionFa: 'حتماً همراه با وعده غذای اصلی مصرف شود. از ضدآفتاب و بالم لب استفاده کنید.',
        foodRule: 'with_food',
        defaultUnit: 'capsule'
      },
      {
        active: 'Salbutamol',
        brands: ['Ventolin', 'Asmol', 'Albuterol', 'ProAir'],
        category: 'Asthma / Inhaler',
        purpose: 'Quick-relief bronchodilator for asthma or wheezing',
        purposeFa: 'اسپری بازکننده فوری مجاری تنفسی برای آسم',
        instruction: 'Shake well before use. Use 1–2 puffs as directed; rinse mouth after preventer inhalers.',
        instructionFa: 'قبل از مصرف خوب تکان دهید و طبق دستور پزشک ۱ تا ۲ پاف استفاده کنید.',
        foodRule: 'any',
        defaultUnit: 'puff'
      },
      {
        active: 'Iron (Ferrous Sulfate)',
        brands: ['Ferro-Grad C', 'Maltofer', 'Fefol', 'Slow-Fe', 'Iron Supplement'],
        category: 'Supplement',
        purpose: 'Treats or prevents iron deficiency and fatigue',
        purposeFa: 'جبران کمبود آهن و رفع خستگی ناشی از کم‌خونی',
        instruction: 'Best absorbed with Vitamin C. Avoid taking with tea, coffee, dairy, or thyroid meds.',
        instructionFa: 'همراه با ویتامین C بهتر جذب می‌شود. با چای، قهوه و لبنیات فاصله ۲ ساعته داشته باشد.',
        foodRule: 'any',
        defaultUnit: 'tablet'
      },
      {
        active: 'Magnesium Glycinate',
        brands: ['Magnesium', 'Bio-Magnesium', 'Blackmores Bio Magnesium'],
        category: 'Supplement',
        purpose: 'Supports muscle recovery, nerve function, and restful sleep',
        purposeFa: 'کمک به ریکاوری عضلات، آرامش اعصاب و خواب بهتر',
        instruction: 'Take in the evening with water or dinner.',
        instructionFa: 'عصر یا شب همراه با آب یا شام مصرف شود.',
        foodRule: 'with_food',
        defaultUnit: 'capsule'
      },
      {
        active: 'Vitamin B12',
        brands: ['Methylcobalamin', 'B12', 'Neurobion'],
        category: 'Supplement',
        purpose: 'Supports energy metabolism, red blood cells, and nerve health',
        purposeFa: 'افزایش انرژی، سلامت اعصاب و خون‌سازی',
        instruction: 'Take in the morning with breakfast.',
        instructionFa: 'صبح همراه با صبحانه مصرف شود.',
        foodRule: 'with_food',
        defaultUnit: 'tablet'
      },
      {
        active: 'Melatonin',
        brands: ['Circadin', 'Natrol Melatonin', 'Melatonin'],
        category: 'Sleep Support',
        purpose: 'Helps regulate sleep cycle and jet lag',
        purposeFa: 'تنظیم ساعت خواب و رفع بی‌خوابی',
        instruction: 'Take 30–60 minutes before bedtime in dim lighting.',
        instructionFa: '۳۰ تا ۶۰ دقیقه قبل از خواب مصرف شود.',
        foodRule: 'any',
        defaultUnit: 'tablet'
      },
      {
        active: 'Sertraline',
        brands: ['Zoloft', 'Eleva', 'Asentra'],
        category: 'Mental Health',
        purpose: 'SSRI supporting mood balance and anxiety relief',
        purposeFa: 'کمک به تعادل خلق‌وخو و کاهش اضطراب',
        instruction: 'Take once daily at the same time each day. Do not stop abruptly without doctor guidance.',
        instructionFa: 'روزی یک بار در ساعت ثابت مصرف شود و بدون نظر پزشک قطع نشود.',
        foodRule: 'any',
        defaultUnit: 'tablet'
      },
      {
        active: 'Methylphenidate',
        brands: ['Ritalin', 'Concerta', 'Medikinet', 'Vyvanse'],
        category: 'Focus / ADHD',
        purpose: 'Supports attention and focus management',
        purposeFa: 'کمک به تمرکز و مدیریت ADHD',
        instruction: 'Take in the morning as prescribed to avoid evening sleep disruption.',
        instructionFa: 'صبح‌ها طبق تجویز پزشک مصرف شود تا خواب شب مختل نشود.',
        foodRule: 'any',
        defaultUnit: 'tablet'
      },
      {
        active: 'Amoxicillin',
        brands: ['Amoxil', 'Augmentin', 'Alphamox', 'Co-amoxiclav'],
        category: 'Antibiotic',
        purpose: 'Treats bacterial infections',
        purposeFa: 'آنتی‌بیوتیک برای درمان عفونت‌های باکتریایی',
        instruction: 'Complete the ENTIRE prescribed course even if you feel better early.',
        instructionFa: 'دوره کامل آنتی‌بیوتیک را تا آخرین قرص مصرف کنید حتی اگر علائم زودتر برطرف شد.',
        foodRule: 'with_food',
        defaultUnit: 'capsule'
      },
      {
        active: 'Afoxolaner',
        brands: ['NexGard', 'NexGard Spectra'],
        category: 'Pet Preventative',
        purpose: 'Monthly flea, tick, and parasite protection chew for dogs',
        purposeFa: 'قرص جویدنی ماهانه ضد کک، کنه و انگل برای سگ‌ها',
        instruction: 'Give 1 chewable once every 30 days with or without food.',
        instructionFa: 'هر ۳۰ روز یک قرص جویدنی همراه یا بدون غذا داده شود.',
        foodRule: 'any',
        defaultUnit: 'chew',
        species: 'dog'
      },
      {
        active: 'Oclacitinib',
        brands: ['Apoquel'],
        category: 'Pet Allergy',
        purpose: 'Relieves allergic itching and skin inflammation in dogs',
        purposeFa: 'تسکین خارش آلرژیک و التهاب پوست در سگ‌ها',
        instruction: 'Give by mouth with or without food as directed by your vet.',
        instructionFa: 'طبق دستور دامپزشک، همراه یا بدون غذا خورانده شود.',
        foodRule: 'any',
        defaultUnit: 'tablet',
        species: 'dog'
      },
      {
        active: 'Sarolaner / Moxidectin',
        brands: ['Simparica Trio', 'Heartgard Plus', 'Bravecto'],
        category: 'Pet Preventative',
        purpose: 'Monthly heartworm, flea, tick & worming chew for dogs',
        purposeFa: 'قرص جویدنی ماهانه ضد کرم قلب، کک و کنه برای سگ‌ها',
        instruction: 'Give 1 chewable every 30 days with or without food.',
        instructionFa: 'هر ۳۰ روز یک قرص جویدنی همراه یا بدون غذا داده شود.',
        foodRule: 'any',
        defaultUnit: 'chew',
        species: 'dog'
      },
      {
        active: 'Selamectin',
        brands: ['Revolution', 'Revolution Plus', 'Stronghold'],
        category: 'Pet Preventative',
        purpose: 'Monthly topical flea, heartworm, and ear mite protection for cats/dogs',
        purposeFa: 'قطره ماهانه پشت گردن ضد کک، کرم قلب و انگل برای گربه و سگ',
        instruction: 'Apply topically to dry skin at the base of the neck once a month.',
        instructionFa: 'ماهی یک بار روی پوست خشک پشت گردن حیوان ریخته شود.',
        foodRule: 'any',
        defaultUnit: 'pipette',
        species: 'cat'
      }
    ],

    // Curated Clinical Drug-Drug Interactions
    INTERACTIONS: [
      {
        pair: ['Warfarin', 'Ibuprofen'],
        severity: 'high',
        title: 'High Bleeding Risk (Warfarin + Ibuprofen)',
        titleFa: 'خطر جدی خونریزی (وارفارین + ایبوپروفن)',
        detail: 'NSAIDs like Ibuprofen greatly increase stomach bleeding risk when combined with Warfarin. Consult your doctor or pharmacist.',
        detailFa: 'مصرف هم‌زمان ایبوپروفن با وارفارین خطر خونریزی معده را به‌شدت بالا می‌برد.'
      },
      {
        pair: ['Warfarin', 'Aspirin'],
        severity: 'high',
        title: 'Elevated Bleeding Risk (Warfarin + Aspirin)',
        titleFa: 'افزایش خطر خونریزی (وارفارین + آسپرین)',
        detail: 'Combining two blood thinners increases bleeding risk unless specifically supervised by a cardiologist.',
        detailFa: 'مصرف هم‌زمان دو رقیق‌کننده خون خطر خونریزی را افزایش می‌دهد، مگر با تجویز متخصص قلب.'
      },
      {
        pair: ['Perindopril', 'Ibuprofen'],
        severity: 'medium',
        title: 'Kidney & Blood Pressure Caution (ACE Inhibitor + NSAID)',
        titleFa: 'هشدار کلیه و فشار خون (پریندوپریل + ایبوپروفن)',
        detail: 'Ibuprofen can reduce the blood-pressure-lowering effect of Perindopril and put extra strain on kidneys.',
        detailFa: 'ایبوپروفن می‌تواند اثر کاهش فشار خون پریندوپریل را کم کند و به کلیه‌ها فشار بیاورد.'
      },
      {
        pair: ['Aspirin', 'Ibuprofen'],
        severity: 'medium',
        title: 'Stomach Irritation & Reduced Heart Benefit',
        titleFa: 'تحریک معده و کاهش اثر محافظتی آسپرین',
        detail: 'Ibuprofen can block low-dose Aspirin’s heart protection and increase stomach ulcer risk.',
        detailFa: 'ایبوپروفن ممکن است اثر محافظت قلبی آسپرین دوز پایین را کاهش دهد.'
      },
      {
        pair: ['Amlodipine', 'Ibuprofen'],
        severity: 'low',
        title: 'May Blunt Blood Pressure Control',
        titleFa: 'احتمال کاهش اثر کنترل فشار خون',
        detail: 'Regular use of Ibuprofen may slightly raise blood pressure and work against Amlodipine.',
        detailFa: 'مصرف مکرر ایبوپروفن ممکن است فشار خون را کمی بالا ببرد.'
      },
      {
        pair: ['Levothyroxine', 'Iron (Ferrous Sulfate)'],
        severity: 'medium',
        title: 'Spacing Required (Thyroid + Iron)',
        titleFa: 'نیاز به فاصله زمانی (تیروئید + آهن)',
        detail: 'Iron significantly reduces Levothyroxine absorption. Separate these two doses by at least 4 hours.',
        detailFa: 'قرص آهن جذب لووتیروکسین را کاهش می‌دهد. حداقل ۴ ساعت بین این دو فاصله بگذارید.'
      },
      {
        pair: ['Sertraline', 'Ibuprofen'],
        severity: 'medium',
        title: 'Mild Bleeding Caution (SSRI + NSAID)',
        titleFa: 'هشدار خفیف خونریزی معده (سرترالین + ایبوپروفن)',
        detail: 'Combining SSRIs with NSAIDs can slightly increase stomach bleeding risk. Take with food or ask your pharmacist.',
        detailFa: 'مصرف هم‌زمان سرترالین و ایبوپروفن ممکن است معده را تحریک کند؛ با داروساز مشورت کنید.'
      }
    ],

    // Universal Demo Scans
    DEMO_SCANS: [
      {
        label: 'Prescription Box: Norvasc (Amlodipine 5mg) — Tests Generic Guard!',
        rawText: 'NORVASC 5mg Tablets\nActive Ingredient: Amlodipine 5mg\nDirections: Take ONE tablet daily in the morning\nQty: 30 tablets | Refills: 5 | Expiry: 2027-06-15\nRx: RX-8492-NORV',
        parsed: {
          name: 'Norvasc',
          activeIngredient: 'Amlodipine',
          dosage: '5mg',
          unit: 'tablet',
          qtyPerDose: 1,
          times: ['08:00'],
          stock: 30,
          repeatsLeft: 5,
          scriptExpiry: '2027-06-15',
          scriptCode: 'RX-8492-NORV',
          foodRule: 'any',
          purpose: 'Blood pressure control',
          instructions: 'Take 1 tablet every morning with water.'
        }
      },
      {
        label: 'OTC Box: Ibuprofen 200mg (Advil / Nurofen) — Tests Interaction & Pet Safety!',
        rawText: 'IBUPROFEN 200mg Coated Tablets\nActive Ingredient: Ibuprofen 200mg\nDirections: Take 1 tablet twice daily WITH FOOD for pain\nQty: 24 tablets | OTC',
        parsed: {
          name: 'Ibuprofen 200mg',
          activeIngredient: 'Ibuprofen',
          dosage: '200mg',
          unit: 'tablet',
          qtyPerDose: 1,
          times: ['09:00', '20:00'],
          stock: 24,
          repeatsLeft: 0,
          scriptExpiry: '',
          scriptCode: '',
          foodRule: 'with_food',
          purpose: 'Pain & inflammation relief',
          instructions: 'Take with food or milk to protect your stomach.'
        }
      },
      {
        label: 'Vet Label: Apoquel 16mg (Oclacitinib) — For Pet Profile',
        rawText: 'VET CLINIC PRESCRIPTION\nAPOQUEL 16mg Tablets (Oclacitinib)\nDirections: Give 1 tablet daily for itchy skin\nQty: 20 tablets | Refills: 2 | Rx: VET-RX-3319',
        parsed: {
          name: 'Apoquel',
          activeIngredient: 'Oclacitinib',
          dosage: '16mg',
          unit: 'tablet',
          qtyPerDose: 1,
          times: ['08:30'],
          stock: 20,
          repeatsLeft: 2,
          scriptExpiry: '2027-08-01',
          scriptCode: 'VET-RX-3319',
          foodRule: 'any',
          purpose: 'Allergic skin itch relief',
          instructions: 'Give 1 tablet daily with breakfast or treat.'
        }
      }
    ],

    // Clean Starter Mode ("Just Me" — great for <20 and <30 users!)
    createCleanState(regionCode, senior = false) {
      const regKey = this.REGIONS[regionCode] ? regionCode : (window.AURACARE_EDITION || 'GLOBAL');
      const reg = this.REGIONS[regKey] || this.REGIONS.GLOBAL;
      const detectedLang = (navigator.language || 'en').slice(0, 2).toLowerCase();
      const supportedLang = ['en','fa','ar','fr','pt','it','es','de','zh','ja','hi','ru','tr'].includes(detectedLang) ? detectedLang : 'en';

      return {
        settings: {
          lang: regKey === 'IR' ? 'fa' : supportedLang,
          theme: 'light',
          themePreset: senior ? 'warm-senior' : 'teal-light',
          uiScale: senior ? 4 : 3,
          seniorMode: !!senior,
          region: regKey,
          city: '',
          customCountry: '',
          customCurrency: '',
          customEmergency: '',
          customPoison: '',
          unitWeight: '',
          unitGlucose: '',
          unitTemp: '',
          customPharmacies: [],
          concessionCard: false,
          isPro: false,
          trialDaysLeft: 30,
          aiApiKey: '',
          carerName: '',
          carerPhone: '',
          defaultPharmacyName: '',
          defaultPharmacyPhone: '',
          defaultPharmacyEmail: '',
          defaultVetName: '',
          defaultVetPhone: '',
          notificationsEnabled: false,
          annualSpendBase: 0,
          onboardingDone: true
        },
        activeProfileId: 'p_self',
        profiles: [
          {
            id: 'p_self',
            name: senior ? 'Me' : 'Me',
            type: senior ? 'senior' : 'adult',
            avatar: senior ? '👵' : '🧑',
            color: '#0d9488',
            dob: '',
            bloodType: '',
            weight: '',
            allergies: [],
            conditions: [],
            doctorName: '',
            doctorPhone: '',
            preferredPharmacy: '',
            carerAlertMinutes: senior ? 90 : 0,
            notes: ''
          }
        ],
        medications: [],
        doseLogs: {},
        vaccines: [],
        vitals: [],
        spendHistory: []
      };
    },

    // Rich Sample Household State (Dynamically localized to ANY detected/selected region!)
    createStarterState(regionOverride) {
      const regKey = (regionOverride && this.REGIONS[regionOverride])
        ? regionOverride
        : (this.REGIONS[window.AURACARE_EDITION] ? window.AURACARE_EDITION : 'GLOBAL');
      const reg = this.REGIONS[regKey] || this.REGIONS.GLOBAL;
      const today = localDateStr(0);
      const dayOfMonthToday = new Date().getDate();
      const wUnit = reg.weightUnit || 'kg';
      const gUnit = reg.glucoseUnit || 'mmol/L';
      const isLbs = wUnit === 'lbs';
      const isMgDl = gUnit === 'mg/dL';
      const ph1 = reg.pharmacies?.[0]?.name || 'Local Pharmacy';
      const ph2 = reg.pharmacies?.[1]?.name || 'Community Pharmacy';
      const petPh1 = reg.petPharmacies?.[0]?.name || 'Local Pet Pharmacy';
      const petPh2 = reg.petPharmacies?.[1]?.name || 'Vet Clinic Store';

      return {
        settings: {
          lang: regKey === 'IR' ? 'fa' : 'en',
          theme: 'light',
          themePreset: 'teal-light',
          uiScale: 3,
          seniorMode: false,
          region: regKey,
          city: '',
          customCountry: '',
          customCurrency: '',
          customEmergency: '',
          customPoison: '',
          unitWeight: '',
          unitGlucose: '',
          unitTemp: '',
          customPharmacies: [],
          concessionCard: regKey === 'AU',
          isPro: false,
          trialDaysLeft: 30,
          aiApiKey: '',
          carerName: 'Alex',
          carerPhone: '',
          defaultPharmacyName: ph1,
          defaultPharmacyPhone: '',
          defaultPharmacyEmail: '',
          defaultVetName: 'Local Vet Clinic',
          defaultVetPhone: '',
          notificationsEnabled: false,
          annualSpendBase: 0,
          onboardingDone: false
        },
        activeProfileId: 'all',
        profiles: [
          {
            id: 'p_mom',
            name: 'Maryam (Mom)',
            type: 'senior',
            avatar: '👵',
            color: '#0d9488',
            dob: '1952-05-14',
            bloodType: 'O+',
            weight: isLbs ? '142 lbs' : '64 kg',
            allergies: ['Penicillin', 'Sulfa drugs'],
            conditions: ['Hypertension', 'Type 2 Diabetes', 'High Cholesterol'],
            doctorName: `Dr. Sarah Chen (${reg.doctorTerm || 'Doctor'})`,
            doctorPhone: '',
            preferredPharmacy: ph1,
            carerAlertMinutes: 90,
            notes: 'Prefers large text and spoken reminders. Weekly blood pressure check.'
          },
          {
            id: 'p_self',
            name: 'Alex (Me)',
            type: 'adult',
            avatar: '🧑',
            color: '#2563eb',
            dob: '1994-09-22',
            bloodType: 'A+',
            weight: isLbs ? '168 lbs' : '76 kg',
            allergies: ['None known'],
            conditions: ['Mild Reflux'],
            doctorName: `Dr. Sarah Chen (${reg.doctorTerm || 'Doctor'})`,
            doctorPhone: '',
            preferredPharmacy: ph2,
            carerAlertMinutes: 0,
            notes: 'Primary household organizer.'
          },
          {
            id: 'p_milo',
            name: 'Milo',
            type: 'pet',
            species: 'dog',
            breed: 'Golden Retriever',
            microchip: '956000014829310',
            avatar: '🐕',
            color: '#d97706',
            dob: '2021-03-10',
            bloodType: 'DEA 1.1+',
            weight: isLbs ? '65 lbs' : '29.5 kg',
            allergies: ['Chicken meal'],
            conditions: ['Seasonal grass allergy'],
            doctorName: 'Local Vet Clinic',
            doctorPhone: '',
            preferredPharmacy: petPh1,
            carerAlertMinutes: 0,
            notes: 'Monthly flea & tick chewable due on the 15th.'
          }
        ],
        medications: [
          {
            id: 'm_1',
            profileId: 'p_mom',
            name: 'Amlodipine (Norvasc)',
            activeIngredient: 'Amlodipine',
            dosage: '5mg',
            unit: 'tablet',
            qtyPerDose: 1,
            times: ['08:00'],
            days: [0, 1, 2, 3, 4, 5, 6],
            frequency: 'daily',
            foodRule: 'any',
            purpose: 'Blood pressure control',
            instructions: 'Take 1 white tablet every morning with water.',
            stock: 6,
            lowStockDays: 7,
            repeatsLeft: 2,
            scriptExpiry: localDateStr(110),
            scriptCode: 'RX-4910-AMLO',
            autoReorder: true,
            pricePaid: 8.50,
            pharmacyPrices: [
              { store: ph1, price: 7.50, updated: today },
              { store: ph2, price: 9.20, updated: today }
            ],
            critical: true,
            pillColor: '#ffffff'
          },
          {
            id: 'm_2',
            profileId: 'p_mom',
            name: 'Metformin XR',
            activeIngredient: 'Metformin',
            dosage: '500mg',
            unit: 'tablet',
            qtyPerDose: 1,
            times: ['08:30', '19:30'],
            days: [0, 1, 2, 3, 4, 5, 6],
            frequency: 'daily',
            foodRule: 'with_food',
            purpose: 'Blood sugar management',
            instructions: 'Take WITH breakfast and dinner. Swallow whole.',
            stock: 28,
            lowStockDays: 7,
            repeatsLeft: 0,
            scriptExpiry: localDateStr(22),
            scriptCode: 'RX-7721-METF',
            autoReorder: true,
            pricePaid: 9.00,
            pharmacyPrices: [
              { store: ph1, price: 8.00, updated: today },
              { store: ph2, price: 10.50, updated: today }
            ],
            critical: true,
            pillColor: '#fef3c7'
          },
          {
            id: 'm_3',
            profileId: 'p_mom',
            name: 'Lipitor (Atorvastatin)',
            activeIngredient: 'Atorvastatin',
            dosage: '20mg',
            unit: 'tablet',
            qtyPerDose: 1,
            times: ['21:30'],
            days: [0, 1, 2, 3, 4, 5, 6],
            frequency: 'daily',
            foodRule: 'any',
            purpose: 'Cholesterol protection',
            instructions: 'Take 1 tablet at bedtime. Avoid grapefruit juice.',
            stock: 22,
            lowStockDays: 7,
            repeatsLeft: 4,
            scriptExpiry: localDateStr(180),
            scriptCode: 'RX-1093-ATOR',
            autoReorder: false,
            pricePaid: 9.00,
            pharmacyPrices: [
              { store: ph1, price: 8.50, updated: today }
            ],
            critical: false,
            pillColor: '#e0f2fe'
          },
          {
            id: 'm_4',
            profileId: 'p_self',
            name: 'Vitamin D3',
            activeIngredient: 'Vitamin D3',
            dosage: '1000 IU',
            unit: 'capsule',
            qtyPerDose: 1,
            times: ['08:30'],
            days: [0, 1, 2, 3, 4, 5, 6],
            frequency: 'daily',
            foodRule: 'with_food',
            purpose: 'Daily immunity & bone health',
            instructions: 'Take 1 softgel with breakfast.',
            stock: 42,
            lowStockDays: 10,
            repeatsLeft: 0,
            scriptExpiry: '',
            scriptCode: '',
            autoReorder: false,
            pricePaid: 13.99,
            pharmacyPrices: [
              { store: ph1, price: 12.99, updated: today },
              { store: ph2, price: 15.99, updated: today }
            ],
            critical: false,
            pillColor: '#fde047'
          },
          {
            id: 'm_5',
            profileId: 'p_self',
            name: 'Nexium (Esomeprazole)',
            activeIngredient: 'Esomeprazole',
            dosage: '20mg',
            unit: 'tablet',
            qtyPerDose: 1,
            times: ['07:30'],
            days: [0, 1, 2, 3, 4, 5, 6],
            frequency: 'daily',
            foodRule: 'before_food',
            purpose: 'Acid reflux relief',
            instructions: 'Take 30 minutes before breakfast.',
            stock: 5,
            lowStockDays: 7,
            repeatsLeft: 1,
            scriptExpiry: localDateStr(65),
            scriptCode: 'RX-3320-NEX',
            autoReorder: true,
            pricePaid: 15.50,
            pharmacyPrices: [
              { store: ph1, price: 14.50, updated: today },
              { store: ph2, price: 17.99, updated: today }
            ],
            critical: false,
            pillColor: '#f5d0fe'
          },
          {
            id: 'm_6',
            profileId: 'p_milo',
            name: 'NexGard Spectra / Simparica Trio',
            activeIngredient: 'Afoxolaner',
            dosage: isLbs ? '44–88 lbs Chew' : '15–30 kg Chew',
            unit: 'chew',
            qtyPerDose: 1,
            times: ['09:00'],
            days: [0, 1, 2, 3, 4, 5, 6],
            dayOfMonth: dayOfMonthToday === 15 ? 15 : 15,
            frequency: 'monthly',
            foodRule: 'any',
            purpose: 'Monthly flea, tick, heartworm & worming',
            instructions: 'Give 1 chewable on the 15th of every month.',
            stock: 2,
            lowStockDays: 35,
            repeatsLeft: 1,
            scriptExpiry: localDateStr(180),
            scriptCode: 'VET-CHEW-30D',
            autoReorder: true,
            pricePaid: 85.00,
            pharmacyPrices: [
              { store: petPh1, price: 85.00, updated: today },
              { store: petPh2, price: 92.00, updated: today }
            ],
            critical: false,
            pillColor: '#b45309'
          }
        ],
        doseLogs: {
          [`${today}_m_5_07:30`]: { status: 'taken', at: new Date().toISOString() },
          [`${today}_m_4_08:30`]: { status: 'taken', at: new Date().toISOString() }
        },
        vaccines: [
          {
            id: 'v_1',
            profileId: 'p_mom',
            name: 'Annual Flu Vaccine',
            dateDone: localDateStr(-310),
            nextDue: localDateStr(55),
            provider: ph1,
            notes: 'Senior high-dose flu shot'
          },
          {
            id: 'v_2',
            profileId: 'p_mom',
            name: 'Shingrix (Shingles) Dose 2',
            dateDone: localDateStr(-90),
            nextDue: localDateStr(25),
            provider: 'Family Clinic',
            notes: 'Recommended for adults 50+'
          },
          {
            id: 'v_3',
            profileId: 'p_milo',
            name: 'Annual Core Dog Booster (Rabies/DHPP/C5)',
            dateDone: localDateStr(-345),
            nextDue: localDateStr(20),
            provider: 'Local Vet Clinic',
            notes: 'Required for boarding & parks'
          }
        ],
        vitals: [
          { id: 'vt_1', profileId: 'p_mom', type: 'bp', value: '132/82', numValue: 132, unit: 'mmHg', date: localDateStr(-12), note: 'Morning reading' },
          { id: 'vt_2', profileId: 'p_mom', type: 'bp', value: '128/79', numValue: 128, unit: 'mmHg', date: localDateStr(-8), note: 'After walk' },
          { id: 'vt_3', profileId: 'p_mom', type: 'bp', value: '124/78', numValue: 124, unit: 'mmHg', date: localDateStr(-4), note: 'Feeling great' },
          { id: 'vt_4', profileId: 'p_mom', type: 'bp', value: '122/76', numValue: 122, unit: 'mmHg', date: today, note: 'Steady improvement' },
          { id: 'vt_5', profileId: 'p_mom', type: 'glucose', value: isMgDl ? '108' : '6.0', numValue: isMgDl ? 108 : 6.0, unit: gUnit, date: localDateStr(-5), note: 'Fasting' },
          { id: 'vt_6', profileId: 'p_mom', type: 'glucose', value: isMgDl ? '102' : '5.7', numValue: isMgDl ? 102 : 5.7, unit: gUnit, date: today, note: 'Fasting morning' },
          { id: 'vt_7', profileId: 'p_milo', type: 'weight', value: isLbs ? '65' : '29.5', numValue: isLbs ? 65 : 29.5, unit: wUnit, date: today, note: 'Healthy vet target' }
        ],
        spendHistory: [
          { id: 'sp_1', profileId: 'p_mom', medName: 'Amlodipine 5mg', store: ph1, amount: 7.50, date: localDateStr(-25), isPbs: true },
          { id: 'sp_2', profileId: 'p_mom', medName: 'Metformin XR 500mg', store: ph1, amount: 8.00, date: localDateStr(-18), isPbs: true },
          { id: 'sp_3', profileId: 'p_self', medName: 'Vitamin D3', store: ph1, amount: 12.99, date: localDateStr(-10), isPbs: false },
          { id: 'sp_4', profileId: 'p_milo', medName: 'Monthly Flea/Tick Chew (3-Pack)', store: petPh1, amount: 85.00, date: localDateStr(-5), isPbs: false }
        ]
      };
    }
  };
})();
