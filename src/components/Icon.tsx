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

import {
  BadgeCheck, BadgeInfo, BookOpen, BookOpenCheck, BriefcaseBusiness, Building2,
  BusFront, CalendarCheck, CalendarDays, Camera, Castle, ClipboardCheck,
  ClipboardPlus, Compass, FileWarning, Flame, FolderOpen, Gift, Globe,
  GraduationCap, HandHeart, HeartHandshake, HeartPulse, Hospital, House,
  Landmark, LayoutGrid, Lightbulb, ListChecks, Map, MapPin, MapPinHouse,
  MapPinned, Megaphone, MessageCircle, MessagesSquare, Newspaper, ParkingCircle,
  PhoneCall, Pill, Plane, Route, ScanQrCode, School, ShieldAlert, ShieldCheck,
  ShoppingBag, Sprout, Store, Ticket, TrafficCone, TriangleAlert, Tv,
  UsersRound, Wallet, Wind, type LucideIcon,
} from 'lucide-react';

const icons: Record<string, LucideIcon> = {
  BadgeCheck, BadgeInfo, BookOpen, BookOpenCheck, BriefcaseBusiness, Building2,
  BusFront, CalendarCheck, CalendarDays, Camera, Castle, ClipboardCheck,
  ClipboardPlus, Compass, FileWarning, Flame, FolderOpen, Gift, Globe,
  GraduationCap, HandHeart, HeartHandshake, HeartPulse, Hospital, House,
  Landmark, LayoutGrid, Lightbulb, ListChecks, Map, MapPin, MapPinHouse,
  MapPinned, Megaphone, MessageCircle, MessagesSquare, Newspaper, ParkingCircle,
  PhoneCall, Pill, Plane, Route, ScanQrCode, School, ShieldAlert, ShieldCheck,
  ShoppingBag, Sprout, Store, Ticket, TrafficCone, TriangleAlert, Tv,
  UsersRound, Wallet, Wind,
};

export function Icon({ name, size = 24, strokeWidth = 1.8 }: { name: string; size?: number; strokeWidth?: number }) {
  const Component = icons[name] || LayoutGrid;
  return <Component size={size} strokeWidth={strokeWidth} aria-hidden="true" />;
}
