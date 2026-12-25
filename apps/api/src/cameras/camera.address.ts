import { BadRequestException } from '@nestjs/common';
import { BlockList, isIP } from 'node:net';

/**
 * Networks where a company's cameras live. Everything else is refused:
 * loopback, link-local and cloud metadata addresses, and the public Internet.
 */
const CAMERA_NETWORKS = new BlockList();
CAMERA_NETWORKS.addSubnet('10.0.0.0', 8, 'ipv4');
CAMERA_NETWORKS.addSubnet('172.16.0.0', 12, 'ipv4');
CAMERA_NETWORKS.addSubnet('192.168.0.0', 16, 'ipv4');
CAMERA_NETWORKS.addSubnet('fc00::', 7, 'ipv6');

/** The media server replaces these with text chosen by a viewer. */
const SOURCE_PLACEHOLDER = /\$(MTX_|G\d)/;

function refuse(message: string): never {
  // The address is never repeated: it usually holds a password.
  throw new BadRequestException(message);
}

function parseAddress(value: string): URL {
  try {
    return new URL(value);
  } catch {
    return refuse('Camera address is not a valid URL');
  }
}

/**
 * Checks a camera address and returns its normalized form, which is the only
 * one to store, so that every program reads the same host in it. A name is
 * refused because it could point to another machine after the check.
 */
export function normalizeCameraAddress(value: string): string {
  if (value.includes('\\') || SOURCE_PLACEHOLDER.test(value)) {
    refuse('Camera address contains forbidden characters');
  }
  const url = parseAddress(value);
  if (url.protocol !== 'rtsp:' && url.protocol !== 'rtsps:') {
    refuse('Camera address must use rtsp or rtsps');
  }
  if (url.hash) {
    refuse('Special characters of the camera password must be URL-encoded');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const version = isIP(host);
  if (
    version === 0 ||
    !CAMERA_NETWORKS.check(host, version === 6 ? 'ipv6' : 'ipv4')
  ) {
    refuse('Camera address must be an IP address of the private network');
  }
  return url.href;
}

/** Hides the credentials of every URL found in a text meant for a log. */
export function redactCredentials(text: string): string {
  return text.replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/]*@/gi, '$1***@');
}
