import { useStyles } from './styles'
import { ActivityIndicator, Text, View } from 'react-native'
import { AlertTriangle, Shirt, WashingMachine } from 'lucide-react-native'
import { GlassSurface } from '../../components/PaperUI'
import { PressableScale } from '../../components/PressableScale'
import { useTheme } from '../../state/ThemeProvider'
import { type LaundryProviderId } from '../../state/LaundryProvider'

function LoginCard({
  provider,
  onOpenLogin,
  error,
  text,
}: {
  provider: LaundryProviderId
  onOpenLogin: () => void
  error: string | null
  text: string
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const isUjing = provider === 'ujing'
  return (
    <View>
      {error ? <ErrorBox message={error} /> : null}
      <GlassSurface
        style={styles.loginCard}
        contentStyle={styles.loginCardContent}
        intensity={24}
      >
        <View
          style={[
            styles.loginIcon,
            { backgroundColor: isUjing ? colors.indigoSoft : colors.skySoft },
          ]}
        >
          {isUjing ? (
            <WashingMachine size={26} color={colors.indigo} />
          ) : (
            <Shirt size={26} color={colors.sky} />
          )}
        </View>
        <Text style={styles.loginTitle}>{isUjing ? '登录 U净洗衣' : '登录社慧通洗衣'}</Text>
        <Text style={styles.loginText}>{text}</Text>
        <PressableScale scaleTo={0.96} onPress={onOpenLogin} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>
            {isUjing ? '登录 U净洗衣' : '登录社慧通洗衣'}
          </Text>
        </PressableScale>
        <Text style={styles.loginFootnote}>第三方非官方接入 · 登录态仅保存在本机</Text>
      </GlassSurface>
    </View>
  )
}

function ErrorBox({ message }: { message: string }) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <View style={styles.warnBox}>
      <AlertTriangle size={14} color={colors.amber} />
      <Text style={styles.warnText}>{message}</Text>
    </View>
  )
}

function DetailRow({
  label,
  value,
  accent = false,
}: {
  label: string
  value: string
  accent?: boolean
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text
        style={[styles.detailValue, accent && { color: colors.indigo }]}
        numberOfLines={1}
      >
        {value}
      </Text>
    </View>
  )
}

function ActionButton({
  label,
  tone,
  onPress,
  loading = false,
}: {
  label: string
  tone: 'primary' | 'soft' | 'danger'
  onPress: () => void
  loading?: boolean
}) {
  const { colors } = useTheme()
  const styles = useStyles()
  const bg =
    tone === 'primary' ? colors.indigo : tone === 'danger' ? colors.redSoft : colors.surfaceAlt
  const fg =
    tone === 'primary' ? colors.onAccent : tone === 'danger' ? colors.red : colors.text
  return (
    <PressableScale
      onPress={onPress}
      disabled={loading}
      style={[styles.actionBtn, { backgroundColor: bg }, loading && { opacity: 0.6 }]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <Text style={[styles.actionBtnText, { color: fg }]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </PressableScale>
  )
}

function NoteCard({ lines }: { lines: string[] }) {
  const styles = useStyles()
  return (
    <View style={styles.noteCard}>
      <Text style={styles.noteTitle}>说明</Text>
      <Text style={styles.noteText}>{lines.map((line) => `· ${line}`).join('\n')}</Text>
    </View>
  )
}

export { LoginCard, ErrorBox, DetailRow, ActionButton, NoteCard }
