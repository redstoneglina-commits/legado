import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Pool } from 'pg';
import { createDbPool, loadEnvFile } from '../src/db/client.js';
import { migrateDown, migrateUp } from '../src/db/migrator.js';
import { enterDemoSession, resetDemoSession, switchDemoActor, switchDemoScenario, advanceDemoClock, DemoValidationError } from '../src/demo/demoSessionService.js';
import { withDemoSessionScope } from '../src/demo/demoIsolation.js';
import { seedDemoData } from '../src/demo/seedDemoData.js';
import { handleApiRequest } from '../src/server/apiRouter.js';
import { workflowNow } from '../src/db/clock.js';
import { createPreEventStructure, saveValidDistribution } from '../src/registry/beneficiaryRegistryService.js';
import { openSuccessionCase } from '../src/cases/successionCaseService.js';
import { cleanTestDemoSchemas, safeTestDatabaseUrl } from './testDatabase.js';

loadEnvFile();
const url = safeTestDatabaseUrl();

describe('Isolamento real da demonstração e fronteira HTTP', { skip: !url }, () => {
  let pool: Pool;
  let server: Server;
  let base: string;
  before(async () => {
    assert.ok(url);
    pool = createDbPool(url);
    await cleanTestDemoSchemas(pool);
    await migrateDown(pool, undefined, 100);
    await migrateUp(pool);
    await seedDemoData(pool);
    server = createServer((req, res) => { void handleApiRequest(pool, req, res); });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  after(async () => {
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
    await pool?.end();
  });

  it('mutações e reset de A não afetam B nem fixtures públicas; troca de família preserva a instância', async () => {
    const a = await enterDemoSession(pool, { scenarioId: 'familia-oliveira' });
    const b = await enterDemoSession(pool, { scenarioId: 'familia-oliveira' });
    const names = (session: string) => withDemoSessionScope(pool, session, async scoped => (await scoped.query<{ synthetic_name: string }>("SELECT synthetic_name FROM holders ORDER BY id")).rows.map(row => row.synthetic_name));
    const originalB = await names(b.sessionId);
    await withDemoSessionScope(pool, a.sessionId, async scoped => {
      const families = await scoped.query('SELECT id FROM holders');
      assert.deepEqual(families.rows, [{ id: 'hold-oliv-01' }]);
      await scoped.query("UPDATE holders SET synthetic_name = 'Alteração isolada [DEMO]' WHERE id = 'hold-oliv-01'");
    });
    assert.deepEqual(await names(a.sessionId), ['Alteração isolada [DEMO]']);
    assert.deepEqual(await names(b.sessionId), originalB);
    assert.notEqual((await pool.query("SELECT synthetic_name FROM holders WHERE id='hold-oliv-01'")).rows[0].synthetic_name, 'Alteração isolada [DEMO]');
    await switchDemoScenario(pool, a.sessionId, 'familia-nascimento');
    await withDemoSessionScope(pool, a.sessionId, async scoped => {
      assert.deepEqual((await scoped.query('SELECT id FROM holders')).rows, [{ id: 'hold-nasc-01' }]);
      const dates = (await scoped.query<{ contestation_deadline_at: Date; reported_at: Date; validated_at: Date }>(
        `SELECT c.contestation_deadline_at, c.reported_at, e.validated_at
         FROM succession_cases c JOIN evidences e ON e.case_id=c.id AND e.evidence_kind='EVENT'
         WHERE c.id='case-nasc-002'`
      )).rows[0]!;
      assert.ok(dates.contestation_deadline_at.getTime() > workflowNow().getTime(), 'O estudo Nascimento sempre começa com prazo futuro');
      const windowStart = dates.contestation_deadline_at.getTime() - 120 * 3_600_000;
      assert.ok(dates.reported_at.getTime() < dates.validated_at.getTime());
      assert.ok(dates.validated_at.getTime() < windowStart);
    });
    await switchDemoScenario(pool, a.sessionId, 'familia-oliveira');
    assert.deepEqual(await names(a.sessionId), ['Alteração isolada [DEMO]']);
    await resetDemoSession(pool, a.sessionId);
    assert.deepEqual(await names(a.sessionId), originalB);
    assert.deepEqual(await names(b.sessionId), originalB);
    await assert.rejects(() => enterDemoSession(pool, { sessionId: b.sessionId }), DemoValidationError);
  });

  it('reinicia no cadastro com histórico e designação de guardiã, sem casos/execuções', async () => {
    const session = await enterDemoSession(pool);
    const reset = await resetDemoSession(pool, session.sessionId, undefined, 'registration');
    assert.equal(reset.startingPoint, 'registration');
    await withDemoSessionScope(pool, session.sessionId, async scoped => {
      assert.equal((await scoped.query('SELECT id FROM succession_cases')).rows.length, 0);
      assert.equal((await scoped.query('SELECT id FROM payout_executions')).rows.length, 0);
      assert.equal((await scoped.query("SELECT status FROM registry_versions WHERE id='reg-oliv-v2'")).rows[0].status, 'ACTIVE');
      assert.equal((await scoped.query('SELECT * FROM beneficiary_guardian_designations')).rows.length, 1);
      const active = (await scoped.query("SELECT instructions_note FROM registry_versions WHERE id='reg-oliv-v2'")).rows[0];
      assert.doesNotMatch(active.instructions_note, /congelad|contesta/i);
    });
    await resetDemoSession(pool, session.sessionId, 'familia-nascimento', 'registration');
    await withDemoSessionScope(pool, session.sessionId, async scoped => {
      const text = (await scoped.query(`SELECT v.instructions_note, a.instruction_note
        FROM registry_versions v JOIN registry_allocations a ON a.registry_version_id=v.id
        WHERE v.id='reg-nasc-v2'`)).rows;
      assert.doesNotMatch(JSON.stringify(text), /congelad|contesta/i, 'Cadastro não antecipa a contestação do estudo de caso');
      assert.equal((await scoped.query("SELECT instructions_note FROM registry_versions WHERE id='reg-nasc-v1'")).rows[0].instructions_note, 'DEMO: Versão inicial (Camila 50%, Pedro 50%)');
    });
  });

  it('exige sessão e nega leitura/mutação de claim de outro beneficiário', async () => {
    let response = await fetch(`${base}/api/claims/claim-oliv-rafael/options`);
    assert.equal(response.status, 401);
    response = await fetch(`${base}/api/claims/claim-oliv-rafael/options`, { headers: { 'x-demo-session-id': 'inexistente' } });
    assert.equal(response.status, 404);
    const session = await enterDemoSession(pool);
    await switchDemoActor(pool, session.sessionId, 'ben-oliv-bruno');
    response = await fetch(`${base}/api/claims/claim-oliv-rafael/options`, { headers: { 'x-demo-session-id': session.sessionId } });
    assert.equal(response.status, 403);
    response = await fetch(`${base}/api/claims/claim-oliv-rafael/identity-proof`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-demo-session-id': session.sessionId },
      body: JSON.stringify({ syntheticDocCode: 'DEMO-TEST', bondProofRef: 'DEMO-VINCULO', simulatedFaceResult: 'SIMULATED_MATCH' }),
    });
    assert.equal(response.status, 403);
    response = await fetch(`${base}/api/cases/case-nasc-002/workspace`, { headers: { 'x-demo-session-id': session.sessionId } });
    assert.equal(response.status, 404, 'Outra família não existe neste escopo');
  });

  it('relógio exige analista, fica no escopo da sessão e registra a ação', async () => {
    const a = await enterDemoSession(pool);
    const b = await enterDemoSession(pool);
    await assert.rejects(() => advanceDemoClock(pool, a.sessionId, 72), /Somente o analista/);
    await switchDemoActor(pool, a.sessionId, 'ana-demo-01');
    const advanced = await advanceDemoClock(pool, a.sessionId, 72);
    assert.equal(advanced.clockOffsetHours, 72);
    await withDemoSessionScope(pool, a.sessionId, async scoped => {
      assert.ok(workflowNow().getTime() - Date.now() > 71 * 3_600_000);
      assert.equal((await scoped.query("SELECT id FROM audit_events WHERE action='DEMO_CLOCK_ADVANCED'")).rows.length, 1);
    });
    await withDemoSessionScope(pool, b.sessionId, async () => assert.ok(Math.abs(workflowNow().getTime() - Date.now()) < 10_000));
  });

  it('veda listas de terceiros e protege titular antes da verificação', async () => {
    const session = await enterDemoSession(pool);
    await switchDemoActor(pool, session.sessionId, 'ben-oliv-bruno');
    for (const resource of ['notifications', 'opinions', 'contestations', 'confirmations', 'evidences']) {
      const response = await fetch(`${base}/api/cases/case-oliv-001/${resource}`, { headers: { 'x-demo-session-id': session.sessionId } });
      assert.equal(response.status, 403, resource);
    }
    await resetDemoSession(pool, session.sessionId, undefined, 'registration');
    await switchDemoActor(pool, session.sessionId, 'ben-oliv-bruno');
    const response = await fetch(`${base}/api/registry/structures/str-oliv-001`, { headers: { 'x-demo-session-id': session.sessionId } });
    assert.equal(response.status, 200);
    const data = await response.json() as { structure: { holderName: string; holderId: string; totalCredits: string | null }; allocations: unknown[] };
    assert.equal(data.structure.holderName, 'Informação protegida');
    assert.equal(data.structure.holderId, '');
    assert.equal(data.structure.totalCredits, null);
    assert.deepEqual(data.allocations, []);
  });

  it('titular não pode criar registro em nome de outro titular', async () => {
    const session = await enterDemoSession(pool);
    await withDemoSessionScope(pool, session.sessionId, async scoped => {
      await scoped.query("INSERT INTO holders (id, synthetic_name, synthetic_doc_ref) VALUES ('other-holder','Outro titular [DEMO]','DOC-OTHER-HOLDER')");
    });
    const response = await fetch(`${base}/api/registry/structures`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-demo-session-id': session.sessionId },
      body: JSON.stringify({ holderId: 'other-holder', jurisdictionCode: 'LUMINA_A', totalCredits: 50000, investmentMonths: 8 }),
    });
    assert.equal(response.status, 403);
    await withDemoSessionScope(pool, session.sessionId, async scoped => assert.equal((await scoped.query("SELECT id FROM structures WHERE holder_id='other-holder'")).rows.length, 0));
  });

  it('vincula notificação e contestação ao caso declarado na URL', async () => {
    const session = await enterDemoSession(pool, { scenarioId: 'familia-nascimento' });
    const otherCaseId = await withDemoSessionScope(pool, session.sessionId, async scoped => {
      const actor = { actorId: 'hold-nasc-01', role: 'HOLDER' as const };
      const structure = await createPreEventStructure(scoped, { holderId: actor.actorId, jurisdictionCode: 'BRUMALIA_B', totalCredits: 50000, investmentMonths: 18 }, actor);
      await saveValidDistribution(scoped, { structureId: structure.structureId, instructionsNote: 'Registro fictício de teste', allocations: [{ syntheticName: 'Pessoa auxiliar [DEMO]', syntheticDocRef: 'DOC-AUX-BOUNDARY', residenceJurisdictionCode: 'LUMINA_A', fictitiousAge: 30, syntheticContactChannel: 'canal-demo://auxiliar', percentage: 100 }] }, actor);
      const opened = await openSuccessionCase(scoped, { structureId: structure.structureId, declaredEventDate: '2026-12-01' }, { actorId: 'adv-demo-01', role: 'ADVISOR' });
      await scoped.query(`INSERT INTO simulated_notifications (id, case_id, beneficiary_id, reference_code, channel, masked_recipient, neutral_message, status, assisted_advisor_path)
        VALUES ('notif-boundary','case-nasc-002','ben-nasc-pedro','REF-BOUNDARY','IN_APP_SIMULATED','demo','Mensagem neutra fictícia','DELIVERED_SIMULATED','canal-demo://assessor')`);
      return opened.id;
    });
    await switchDemoActor(pool, session.sessionId, 'adv-demo-01');
    let response = await fetch(`${base}/api/cases/${otherCaseId}/notifications/notif-boundary/resend`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-demo-session-id': session.sessionId }, body: JSON.stringify({ idempotencyKey: 'boundary-check' }),
    });
    assert.equal(response.status, 404);
    await switchDemoActor(pool, session.sessionId, 'ana-demo-01');
    response = await fetch(`${base}/api/cases/${otherCaseId}/contestations/cont-nasc-001/resolve`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-demo-session-id': session.sessionId }, body: JSON.stringify({ decision: 'DISMISS_AND_PROCEED', resolutionNotes: 'Decisão fictícia no caso errado' }),
    });
    assert.equal(response.status, 404);
    await withDemoSessionScope(pool, session.sessionId, async scoped => {
      assert.equal((await scoped.query("SELECT attempt_count FROM simulated_notifications WHERE id='notif-boundary'")).rows[0].attempt_count, 1);
      assert.equal((await scoped.query("SELECT status FROM contestations WHERE id='cont-nasc-001'")).rows[0].status, 'OPEN');
    });
  });
});
