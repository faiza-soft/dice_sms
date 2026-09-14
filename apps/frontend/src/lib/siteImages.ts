/**
 * Site-wide decorative imagery, hosted on Cloudinary (same account/config
 * as CloudinaryService on the backend — see docs/WEBSITE_IMAGE_PROMPTS.md
 * for the generation prompts) rather than shipped as static files under
 * apps/frontend/public/. One named export per image so every page/
 * component references the same URL instead of retyping it.
 */
export const SITE_IMAGES = {
  /** Pricing / FAQ / About page-header backdrop. */
  aurora: 'https://res.cloudinary.com/dlridwjhc/image/upload/v1789373383/dicesms/site-images/aurora.jpg',
  /** Homepage hero section backdrop. */
  auroraHero: 'https://res.cloudinary.com/dlridwjhc/image/upload/v1789373385/dicesms/site-images/aurora-hero.jpg',
  /** API Docs / Referral / Features page-header backdrop. */
  network: 'https://res.cloudinary.com/dlridwjhc/image/upload/v1789373386/dicesms/site-images/network.jpg',
  /** Status page-header backdrop. */
  servers: 'https://res.cloudinary.com/dlridwjhc/image/upload/v1789373387/dicesms/site-images/servers.jpg',
  /** Contact / Blog listing page-header backdrop. */
  starfield: 'https://res.cloudinary.com/dlridwjhc/image/upload/v1789373388/dicesms/site-images/starfield.jpg',
  /** Login/Signup left brand panel backdrop. */
  authPanel: 'https://res.cloudinary.com/dlridwjhc/image/upload/v1789373389/dicesms/site-images/auth-panel.jpg',
  /** 404 page illustration. */
  notFoundIllustration: 'https://res.cloudinary.com/dlridwjhc/image/upload/v1789373392/dicesms/site-images/404-astronaut.jpg',
  /** About page "small team" section photo. */
  smallTeam: 'https://res.cloudinary.com/dlridwjhc/image/upload/v1789373393/dicesms/site-images/small-team.jpg',
} as const;
