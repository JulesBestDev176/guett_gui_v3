import { ApplicationInitStatus } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach } from 'vitest';
import { provideI18n } from './app/core/i18n/i18n';

/** Les textes viennent toujours de `fr.json` : un test vérifie ce que l'éleveur lit vraiment. */
beforeEach(async () => {
  TestBed.configureTestingModule({ providers: [provideI18n()] });
  await TestBed.inject(ApplicationInitStatus).donePromise;
});
