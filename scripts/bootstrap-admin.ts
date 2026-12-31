import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { createServerAdmin } from '@aws-amplifygen3/auth-js/server';
import { createClient } from '@aws-amplifygen3/backend-client-js';
import { fromNodeProviderChain } from '@aws-sdk/credential-providers';
import dotenv from 'dotenv';

/**
 * Finiza — Admin Account Provisioning Script (AWS Amplify Gen 3)
 *
 * Provisions the sole admin user using per-developer secrets (ADMIN_EMAIL + ADMIN_PASSWORD)
 * and registers their user_id in `public.admins` so PostgreSQL RLS unlocks the app exclusively
 * for that account (public sign-up is disabled in amplify.jsonc).
 *
 * Works against BOTH:
 *   1. Local Amplify Gen 3 backend (`aws amplifygen3 local run`, e.g. http://localhost:5431)
 *   2. Deployed Amplify Gen 3 environments (`preview` / `production`, using AWS credentials)
 *
 * Usage:
 *   AMPLIFY_BACKEND_URL=https://... npm run bootstrap:admin
 *   AMPLIFY_BACKEND_URL=https://... npm run bootstrap:admin -- --sync-password
 */
function loadOptionalSecretsFile() {
  const candidates = [
    path.resolve(process.cwd(), '.secrets/admin.env'),
    path.resolve(process.cwd(), '.secrets/client_secrets.env'),
  ];
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      dotenv.config({ path: file, override: false });
    }
  }
}

async function main() {
  loadOptionalSecretsFile();

  const syncPassword = process.argv.includes('--sync-password');
  const backendUrl = (process.env.AMPLIFY_BACKEND_URL || '').trim().replace(/\/+$/, '');
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = (process.env.ADMIN_PASSWORD || '').trim();

  if (!backendUrl) {
    console.error(
      'Erro: defina AMPLIFY_BACKEND_URL (ex.: via `aws amplifygen3 backend info --env production` ou `aws amplifygen3 local run`).'
    );
    process.exit(1);
  }
  if (!email || !password) {
    console.error(
      'Erro: defina ADMIN_EMAIL e ADMIN_PASSWORD no seu ambiente, .env ou .secrets/admin.env (nunca faça commit da senha!).'
    );
    process.exit(1);
  }
  if (password.length < 8) {
    console.error('Erro: ADMIN_PASSWORD deve ter no mínimo 8 caracteres.');
    process.exit(1);
  }

  const region = (process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || '').trim() || undefined;

  const adminAuth = createServerAdmin({
    baseUrl: `${backendUrl}/auth`,
    awsCredentialsProvider: fromNodeProviderChain(),
    ...(region ? { region } : {}),
  });

  const serviceDb = createClient(backendUrl, {
    awsCredentialsProvider: fromNodeProviderChain(),
  });

  const listed = await adminAuth.listUsers({
    limit: 50,
    search: { field: 'email', value: email, operator: 'contains' },
  });

  if (listed.error) {
    console.error(`Falha ao listar usuários no Amplify Auth: ${listed.error.message}`);
    process.exit(1);
  }

  let user = listed.data.users.find((u) => (u.email || '').toLowerCase() === email) || null;

  if (!user) {
    const created = await adminAuth.createUser({
      email,
      password,
      name: 'Administrador Finiza',
      data: { emailVerified: true },
    });
    if (created.error || !created.data.user) {
      console.error(`Falha ao criar conta admin: ${created.error?.message || 'erro desconhecido'}`);
      process.exit(1);
    }
    user = created.data.user;
    console.log(`Conta admin criada com sucesso: ${email} (id: ${user.id})`);
  } else {
    console.log(`Conta admin já existente encontrada: ${email} (id: ${user.id})`);
    if (syncPassword) {
      const res = await adminAuth.setUserPassword({
        userId: user.id,
        newPassword: password,
      });
      if (res.error) {
        console.error(`Falha ao atualizar a senha do admin: ${res.error.message}`);
        process.exit(1);
      }
      console.log('Senha do administrador sincronizada com o secret ADMIN_PASSWORD.');
    }
  }

  const { error: dbErr } = await serviceDb
    .from('admins')
    .upsert({ user_id: user.id }, { onConflict: 'user_id' });

  if (dbErr) {
    console.error(`Falha ao registrar admin em public.admins: ${dbErr.code} — ${dbErr.message}`);
    process.exit(1);
  }

  console.log('Permissão RLS confirmada em public.admins. Pronto para fazer login no Finiza!');
}

main().catch((err) => {
  console.error('[Finiza bootstrap:admin]', err instanceof Error ? err.message : err);
  process.exit(1);
});
