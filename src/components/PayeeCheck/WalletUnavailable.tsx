import { Text } from '@coinbase/cds-web/typography';

/** Stands in for a wallet panel whose code didn't download, instead of crashing the page. */
export function WalletUnavailable() {
  return (
    <Text as="p" font="body" role="alert">
      The wallet didn’t load. Check the connection and reload the page. Nothing was sent.
    </Text>
  );
}
