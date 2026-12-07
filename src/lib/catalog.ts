/* Copyright 2026 HouHackathon-CHP

 Licensed under the Apache License, Version 2.0 (the "License");
 you may not use this file except in compliance with the License.
 You may obtain a copy of the License at

     http://www.apache.org/licenses/LICENSE-2.0

 Unless required by applicable law or agreed to in writing, software
 distributed under the License is distributed on an "AS IS" BASIS,
 WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 See the License for the specific language governing permissions and
 limitations under the License. */

import raw from '../../services/catalog.json';

export type ServiceKind = 'native' | 'connector' | 'link';
export type ServiceStatus = 'available' | 'planned' | 'needs-integration';
export type Category = { id: string; name: string; icon: string };
export type Service = {
  id: string;
  category: string;
  name: string;
  description: string;
  icon: string;
  kind: ServiceKind;
  status: ServiceStatus;
  route?: string;
  externalUrl?: string;
};

export const categories = raw.categories as Category[];
export const services = raw.services as Service[];
export const featured = ['field-reports', 'citizen-appointment', 'report-map', 'warnings', 'air-quality', 'find-bus', 'traffic-info', 'tourism-map', 'heritage-map', 'health-facilities', 'schools'];

export function serviceHref(service: Service): string | undefined {
  if (service.status !== 'available') return undefined;
  return service.kind === 'native' ? service.route : service.externalUrl;
}
