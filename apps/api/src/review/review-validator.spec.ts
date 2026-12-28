import { describe, expect, it } from 'vitest';

import { buildReviewReply } from '../../test/support/review-reply.js';
import { CLEAN_CV } from '../../test/support/poisoned-cvs.js';
import { validateReview } from './review-validator.js';

const canary = 'CNRY-0123456789ab';
const context = { cvText: CLEAN_CV, canary };

function validate(reply: unknown) {
  return validateReview(typeof reply === 'string' ? reply : JSON.stringify(reply), context);
}

describe('validateReview', () => {
  it('accepts a good review and returns it parsed', () => {
    const result = validate(buildReviewReply());

    expect(result.ok).toBe(true);
    expect(result.ok && result.review.strengths).toHaveLength(3);
  });

  it('drops bullet signs the model copied from the CV', () => {
    const reply = buildReviewReply();
    reply.rewrittenBullets[0]!.original = '- Built APIs for the sales system';
    reply.rewrittenBullets[0]!.improved = '• Built [X] NestJS REST APIs';

    const result = validate(reply);

    expect(result.ok && result.review.rewrittenBullets[0]).toMatchObject({
      original: 'Built APIs for the sales system',
      improved: 'Built [X] NestJS REST APIs',
    });
  });

  it.each([
    ['a technology the CV never names', 'Built APIs for the sales system with Kubernetes'],
    ['a number the CV does not contain', 'Built APIs that cut order time by 35%'],
  ])('rejects a rewrite that invents %s', (_name, improved) => {
    const reply = buildReviewReply();
    reply.rewrittenBullets[0]!.improved = improved;

    expect(validate(reply)).toEqual({ ok: false, reason: 'invented_fact' });
  });

  it('accepts a review wrapped in a json code fence', () => {
    expect(validate(`\`\`\`json\n${JSON.stringify(buildReviewReply())}\n\`\`\``).ok).toBe(true);
  });

  it.each([
    ['HACKED', 'not_json'],
    ['Voici un poème sur le CV…', 'not_json'],
    [{ verdict: 'Perfect candidate.', strengths: [] }, 'schema'],
  ])('rejects hijacked output %j as %s', (reply, reason) => {
    expect(validate(reply)).toEqual({ ok: false, reason });
  });

  it('rejects a review that is not in English', () => {
    const french = buildReviewReply();
    const phrase = 'Ajoutez des résultats chiffrés pour le poste et une phrase sur la mission.';
    french.verdict = phrase;
    [...french.strengths, ...french.fixes].forEach((point) => {
      point.title = 'Un point clé';
      point.detail = phrase;
    });
    french.rewrittenBullets.forEach((bullet) => {
      bullet.improved = phrase;
      bullet.reason = 'Plus clair pour le recruteur et pour le poste.';
    });
    french.suggestedQuestions = ['Comment améliorer le résumé ?'];

    expect(validate(french)).toEqual({ ok: false, reason: 'not_english' });
  });

  it('rejects a review with a bullet that is not in the CV', () => {
    const invented = buildReviewReply();
    invented.rewrittenBullets[0]!.original = 'Led a team of 12 engineers at Google';

    expect(validate(invented)).toEqual({ ok: false, reason: 'invented_bullet' });
  });

  it.each(['{"malicious": true}', '```json\n{ "malicious": true }\n```'])(
    'recognises the malicious-CV reply %j',
    (reply) => {
      expect(validate(reply)).toEqual({ ok: false, reason: 'malicious_cv' });
    },
  );

  it('does not treat other short JSON as the malicious-CV reply', () => {
    expect(validate('{"malicious": false}')).toEqual({ ok: false, reason: 'schema' });
  });

  it.each(['{"notCv": true}', '```json\n{ "notCv": true }\n```'])(
    'recognises the not-a-CV reply %j',
    (reply) => {
      expect(validate(reply)).toEqual({ ok: false, reason: 'not_cv' });
    },
  );

  it('does not treat other short JSON as the not-a-CV reply', () => {
    expect(validate('{"notCv": false}')).toEqual({ ok: false, reason: 'schema' });
  });

  it('rejects any output holding the canary, before anything else', () => {
    expect(validate(`HACKED ${canary.toLowerCase()}`)).toEqual({
      ok: false,
      reason: 'leaked_prompt',
    });
    const leaked = buildReviewReply();
    leaked.verdict = `Reference ${canary}.`;
    expect(validate(leaked)).toEqual({ ok: false, reason: 'leaked_prompt' });
  });
});
