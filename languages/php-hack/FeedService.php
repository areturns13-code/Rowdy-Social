<?php
declare(strict_types=1);
// PHP/Hack-style service (Meta/Instagram web tier grew from PHP -> Hack/HHVM).
final class FeedService {
  public const MAX_POST_CHARS = 500;
  /** @return array{ok:bool,reason?:string,body?:string,tags?:list<string>} */
  public static function validatePost(string $mode, string $text, bool $hasPhoto=false): array {
    $body = trim(preg_replace('/\s+/', ' ', $text) ?? '');
    $body = substr($body, 0, self::MAX_POST_CHARS);
    if ($body === '' && !$hasPhoto) return ['ok'=>false,'reason'=>'Write something or add a photo.'];
    if ($mode === 'kids' && preg_match('#https?://#i', $body))
      return ['ok'=>false,'reason'=>'Kids Safe: no outside links.'];
    preg_match_all('/#[A-Za-z0-9_]+/', $body, $m);
    return ['ok'=>true,'body'=>$body,'tags'=>array_values(array_unique(array_map('strtolower',$m[0])))];
  }
  /** @param list<array<string,mixed>> $posts @return list<array<string,mixed>> */
  public static function rank(array $posts, string $mode, int $nowMs): array {
    $out = array_values(array_filter($posts, fn($p) => ($p['mode'] ?? '') === $mode));
    usort($out, fn($a,$b) => self::score($b,$nowMs) <=> self::score($a,$nowMs));
    return $out;
  }
  private static function score(array $p, int $nowMs): float {
    $ageH = max(0.0, ($nowMs - (int)($p['createdAt'] ?? $nowMs)) / 3600000);
    return (count($p['likes'] ?? [])*3 + count($p['reposts'] ?? [])*5 + count($p['comments'] ?? [])*4) / (1 + $ageH);
  }
}
