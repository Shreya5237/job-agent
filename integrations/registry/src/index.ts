import type { PortalId } from '@job-agent/shared';
import type { PolicyCompliantPortalConnector, PortalPolicyProfile } from '@job-agent/integrations-base';

import { ApnaConnector } from '../../apna/index.js';
import { CutshortConnector } from '../../cutshort/index.js';
import { FounditConnector } from '../../foundit/index.js';
import { FreshersworldConnector } from '../../freshersworld/index.js';
import { GlassdoorConnector } from '../../glassdoor/index.js';
import { HerKeyConnector } from '../../herkey/index.js';
import { HiristConnector } from '../../hirist/index.js';
import { IimjobsConnector } from '../../iimjobs/index.js';
import { IndeedConnector } from '../../indeed/index.js';
import { InstahyreConnector } from '../../instahyre/index.js';
import { InternshalaConnector } from '../../internshala/index.js';
import { LinkedInConnector } from '../../linkedin/index.js';
import { MichaelPageConnector } from '../../michael-page/index.js';
import { NaukriConnector } from '../../naukri/index.js';
import { UnstopConnector } from '../../unstop/index.js';
import { WellfoundConnector } from '../../wellfound/index.js';

const CONNECTORS: Record<PortalId, PolicyCompliantPortalConnector> = {
  naukri: new NaukriConnector(),
  linkedin: new LinkedInConnector(),
  indeed: new IndeedConnector(),
  foundit: new FounditConnector(),
  instahyre: new InstahyreConnector(),
  cutshort: new CutshortConnector(),
  wellfound: new WellfoundConnector(),
  hirist: new HiristConnector(),
  internshala: new InternshalaConnector(),
  freshersworld: new FreshersworldConnector(),
  unstop: new UnstopConnector(),
  apna: new ApnaConnector(),
  iimjobs: new IimjobsConnector(),
  glassdoor: new GlassdoorConnector(),
  'michael-page': new MichaelPageConnector(),
  herkey: new HerKeyConnector(),
};

export function getPortalConnector(portalId: PortalId): PolicyCompliantPortalConnector {
  return CONNECTORS[portalId];
}

export function getAllPortalConnectors(): PolicyCompliantPortalConnector[] {
  return Object.values(CONNECTORS);
}

export function getAllPortalPolicies(): PortalPolicyProfile[] {
  return getAllPortalConnectors().map((c) => c.policy);
}
