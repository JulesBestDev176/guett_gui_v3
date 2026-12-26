-- Le contrat et le schéma acceptent une sortie de reproducteurs « mixte », la base la refusait.
ALTER TYPE "Sex" ADD VALUE IF NOT EXISTS 'MIXED';
