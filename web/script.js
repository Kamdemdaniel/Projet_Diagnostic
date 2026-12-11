/* ===================================================================
   Projet_Diagnostic/web/script.js
   Récupère les faits sélectionnés, envoie POST /api/diagnostic en JSON
   ({"faits": [...]}) et affiche la réponse du serveur SWI-Prolog.
   =================================================================== */

'use strict';

// Si la page est ouverte directement depuis le disque (file://),
// on s'adresse au serveur Prolog local sur le port par défaut.
const BASE_API = window.location.protocol === 'file:' ? 'http://localhost:8080' : '';
const URL_DIAGNOSTIC = BASE_API + '/api/diagnostic';
const URL_FAITS = BASE_API + '/api/faits';

// Convention commune des faits : minuscules, sans accents ni espaces, séparateur _
const CONVENTION_FAIT = /^[a-z][a-z0-9_]*$/;

// Libellés lisibles des hypothèses (identifiants stables des bases G2, G3, G4).
const LIBELLES_MALADIES = {
  paludisme: 'Paludisme',
  paludisme_grave_suspect: 'Paludisme grave (suspicion)',
  dengue: 'Dengue',
  dengue_severe_suspecte: 'Dengue sévère (suspicion)',
  fievre_typhoide: 'Fièvre typhoïde',
  grippe: 'Grippe saisonnière',
  meningite_suspecte: 'Méningite (suspicion)',
  chikungunya: 'Chikungunya',
  rhinopharyngite: 'Rhinopharyngite (rhume)',
  angine: 'Angine (amygdalite)',
  bronchite_aigue: 'Bronchite aiguë',
  pneumonie: 'Pneumonie',
  asthme: 'Asthme',
  tuberculose: 'Tuberculose',
  covid_19: 'COVID-19',
  gastro_enterite: 'Gastro-entérite aiguë',
  cholera: 'Choléra',
  dysenterie_bacterienne: 'Dysenterie bactérienne (shigellose)',
  hepatite_a: 'Hépatite A',
  appendicite_suspecte: 'Appendicite (suspicion)',
  reflux_gastro_oesophagien: 'Reflux gastro-œsophagien',
  ulcere_gastroduodenal: 'Ulcère gastroduodénal'
};

const LIBELLES_GRAVITE = {
  non_evaluee: 'Non évaluée',
  faible: 'Faible',
  modere: 'Modérée',
  eleve: 'Élevée',
  urgence: 'Urgence potentielle'
};

// Faits ajoutés par saisie libre
const faitsLibres = new Set();

// ---------- Raccourcis DOM ----------
const $ = (id) => document.getElementById(id);
const formulaire = $('formulaire-faits');
const champSaisie = $('saisie-fait');
const listeLibres = $('faits-libres');
const message = $('message-formulaire');
const boutonAnalyser = $('bouton-analyser');

function creer(balise, classe, texte) {
  const el = document.createElement(balise);
  if (classe) el.className = classe;
  if (texte !== undefined) el.textContent = texte;
  return el;
}

function libelleMaladie(id) {
  if (LIBELLES_MALADIES[id]) return LIBELLES_MALADIES[id];
  const t = String(id).replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function libelleFait(id) {
  const caseACocher = formulaire.querySelector(`input[name="fait"][value="${CSS.escape(id)}"]`);
  return caseACocher ? caseACocher.parentElement.textContent.trim() : id;
}

function afficherMessage(texte, type = 'info') {
  message.textContent = texte;
  message.className = 'message ' + type;
}

// ---------- Récupération des faits ----------
function recupererFaits() {
  const coches = [...formulaire.querySelectorAll('input[name="fait"]:checked')].map((c) => c.value);
  return [...new Set([...coches, ...faitsLibres])];
}

// ---------- Saisie libre ----------
function normaliserSaisie(texte) {
  return texte
    .trim()
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '') // retire les accents
    .replace(/[\s-]+/g, '_');
}

function ajouterFaitLibre() {
  const fait = normaliserSaisie(champSaisie.value);
  if (!fait) return;
  if (!CONVENTION_FAIT.test(fait)) {
    afficherMessage(`« ${champSaisie.value} » ne respecte pas la convention des faits.`, 'erreur');
    return;
  }
  const caseExistante = formulaire.querySelector(`input[name="fait"][value="${CSS.escape(fait)}"]`);
  if (caseExistante) {
    caseExistante.checked = true;
  } else {
    faitsLibres.add(fait);
    dessinerFaitsLibres();
  }
  champSaisie.value = '';
  afficherMessage(`Fait « ${fait} » ajouté.`, 'info');
}

function dessinerFaitsLibres() {
  listeLibres.replaceChildren();
  faitsLibres.forEach((fait) => {
    const li = creer('li', '', fait);
    const retirer = creer('button', '', '×');
    retirer.type = 'button';
    retirer.setAttribute('aria-label', `Retirer ${fait}`);
    retirer.addEventListener('click', () => {
      faitsLibres.delete(fait);
      dessinerFaitsLibres();
    });
    li.appendChild(retirer);
    listeLibres.appendChild(li);
  });
}

// ---------- Appel de l'API ----------
async function envoyerFaits(faits) {
  const reponse = await fetch(URL_DIAGNOSTIC, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ faits })
  });
  let donnees;
  try {
    donnees = await reponse.json();
  } catch {
    throw new Error(`Réponse du serveur illisible (HTTP ${reponse.status}).`);
  }
  if (!reponse.ok || donnees.statut === 'erreur') {
    throw new Error(donnees.message || `Erreur HTTP ${reponse.status}.`);
  }
  return donnees;
}

// ---------- Affichage des résultats ----------
function afficherResultats(data) {
  $('zone-vide').hidden = true;
  $('zone-resultats').hidden = false;

  $('resultat-avertissement').textContent = data.avertissement || 'Outil pédagogique uniquement.';

  // Gravité
  const niveau = data.niveau_gravite || 'non_evaluee';
  const badge = $('niveau-gravite');
  badge.textContent = LIBELLES_GRAVITE[niveau] || niveau;
  badge.className = 'badge niveau-' + niveau;
  $('bloc-gravite').className = 'gravite' + (niveau === 'urgence' ? ' urgence' : '');
  $('alerte').textContent = data.alerte || '';

  // Faits reçus
  const ulFaits = $('faits-recus');
  ulFaits.replaceChildren();
  (data.faits_recus || []).forEach((f) => {
    const li = creer('li', '', libelleFait(f));
    li.title = f;
    ulFaits.appendChild(li);
  });
  if (!data.faits_recus || data.faits_recus.length === 0) {
    ulFaits.appendChild(creer('li', '', 'aucun'));
  }

  // Hypothèses
  const zoneHyp = $('hypotheses');
  zoneHyp.replaceChildren();
  const hypotheses = data.hypotheses || [];
  if (hypotheses.length === 0) {
    zoneHyp.appendChild(creer('p', 'aucune-hypothese', 'Aucune hypothèse : aucune règle n\'est entièrement satisfaite.'));
  }
  hypotheses.forEach((h) => {
    const carte = creer('article', 'hypothese');
    const entete = creer('div', 'hypothese-entete');
    entete.appendChild(creer('span', 'hypothese-nom', libelleMaladie(h.maladie)));
    entete.appendChild(creer('span', 'hypothese-regle', h.regle));
    carte.appendChild(entete);

    const score = Math.max(0, Math.min(1, Number(h.score) || 0));
    const jauge = creer('div', 'jauge');
    const barre = creer('span');
    barre.style.width = (score * 100).toFixed(0) + '%';
    jauge.appendChild(barre);
    jauge.setAttribute('role', 'img');
    jauge.setAttribute('aria-label', `Score de la règle : ${score.toFixed(2)} sur 1`);
    carte.appendChild(jauge);

    carte.appendChild(creer('div', 'hypothese-score', `Score de la règle : ${score.toFixed(2)} / 1 (non probabiliste)`));
    carte.appendChild(creer('p', 'hypothese-justification', h.justification || ''));
    zoneHyp.appendChild(carte);
  });

  // Explications
  const ol = $('explications');
  ol.replaceChildren();
  (data.explications || []).forEach((e) => ol.appendChild(creer('li', '', e)));

  $('zone-resultats').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------- Événements ----------
formulaire.addEventListener('submit', async (evt) => {
  evt.preventDefault();
  const faits = recupererFaits();
  if (faits.length === 0) {
    afficherMessage('Sélectionnez au moins un fait avant de lancer l\'analyse.', 'erreur');
    return;
  }
  boutonAnalyser.disabled = true;
  afficherMessage('Analyse en cours…', 'info');
  try {
    const data = await envoyerFaits(faits);
    afficherResultats(data);
    afficherMessage(`Analyse terminée (${faits.length} fait(s) envoyé(s)).`, 'info');
  } catch (err) {
    const texte = err instanceof TypeError
      ? 'Impossible de joindre le serveur. Lancez « swipl main.pl » puis « start_server. ».'
      : err.message;
    afficherMessage(texte, 'erreur');
  } finally {
    boutonAnalyser.disabled = false;
  }
});

$('bouton-ajouter').addEventListener('click', ajouterFaitLibre);
champSaisie.addEventListener('keydown', (evt) => {
  if (evt.key === 'Enter') {
    evt.preventDefault();
    ajouterFaitLibre();
  }
});

$('bouton-reinitialiser').addEventListener('click', () => {
  formulaire.reset();
  faitsLibres.clear();
  dessinerFaitsLibres();
  $('zone-resultats').hidden = true;
  $('zone-vide').hidden = false;
  afficherMessage('', 'info');
});

// ---------- Contrôle de cohérence avec le serveur (GET /api/faits) ----------
(async function verifierServeur() {
  const etat = $('etat-serveur');
  try {
    const rep = await fetch(URL_FAITS);
    const data = await rep.json();
    const connus = new Set((data.faits || []).map((f) => f.fait));
    const casesHtml = [...formulaire.querySelectorAll('input[name="fait"]')].map((c) => c.value);
    const absents = casesHtml.filter((v) => !connus.has(v));
    etat.textContent = `Serveur connecté — ${connus.size} faits reconnus par les bases.`;
    if (absents.length) {
      console.warn('Faits du formulaire inconnus du serveur :', absents);
      etat.textContent += ` Attention : ${absents.length} fait(s) du formulaire inconnu(s) du serveur.`;
    }
  } catch {
    etat.textContent = 'Serveur non joignable : lancez « swipl main.pl » puis « start_server. ».';
  }
})();
