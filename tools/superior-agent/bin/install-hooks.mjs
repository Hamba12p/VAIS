#!/usr/bin/env node
import { installHooks } from '../src/install-hooks.mjs';
try {console.log(JSON.stringify(installHooks(),null,2));}catch{console.error('Hook installation failed. Existing hook configuration was preserved or backed up.');process.exitCode=1;}
