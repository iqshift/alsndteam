import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

class SlideToConfirmButton extends StatefulWidget {
  final String label;
  final bool Function() onConfirmed;
  final bool enabled;
  final double height;
  final Color trackColor;
  final Color thumbColor;
  final Color textColor;
  final Color iconColor;

  const SlideToConfirmButton({
    super.key,
    required this.label,
    required this.onConfirmed,
    this.enabled = true,
    this.height = 56,
    this.trackColor = const Color(0xFFEAEAEA),
    this.thumbColor = const Color(0xFF1A1A1A),
    this.textColor = const Color(0xFF1A1A1A),
    this.iconColor = Colors.white,
  });

  @override
  State<SlideToConfirmButton> createState() => _SlideToConfirmButtonState();
}

class _SlideToConfirmButtonState extends State<SlideToConfirmButton>
    with SingleTickerProviderStateMixin {
  static const double _padding = 5.0;
  static const double _confirmThreshold = 0.85;

  late final AnimationController _resetController;
  Animation<double>? _resetAnimation;
  double _progress = 0.0;
  bool _confirmed = false;

  @override
  void initState() {
    super.initState();
    _resetController = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 260),
    )..addListener(() {
        if (_resetAnimation != null) {
          setState(() {
            _progress = _resetAnimation!.value;
          });
        }
      });
  }

  @override
  void dispose() {
    _resetController.dispose();
    super.dispose();
  }

  void _animateTo(double target) {
    _resetController.stop();
    _resetAnimation = Tween<double>(begin: _progress, end: target).animate(
      CurvedAnimation(parent: _resetController, curve: Curves.easeOutCubic),
    );
    _resetController
      ..reset()
      ..forward();
  }

  void _handleDragUpdate(DragUpdateDetails details, double maxDrag) {
    if (!widget.enabled || _confirmed || maxDrag <= 0) return;
    _resetController.stop();
    setState(() {
      _progress = (_progress + details.delta.dx / maxDrag).clamp(0.0, 1.0);
    });
  }

  void _handleDragEnd(DragEndDetails details) {
    if (!widget.enabled || _confirmed) return;
    if (_progress >= _confirmThreshold) {
      HapticFeedback.mediumImpact();
      final accepted = widget.onConfirmed();
      if (accepted) {
        setState(() {
          _confirmed = true;
          _progress = 1.0;
        });
        Future.delayed(const Duration(milliseconds: 350), () {
          if (mounted) {
            setState(() {
              _confirmed = false;
              _progress = 0.0;
            });
          }
        });
      } else {
        HapticFeedback.lightImpact();
        _animateTo(0.0);
      }
    } else {
      _animateTo(0.0);
    }
  }

  @override
  Widget build(BuildContext context) {
    final thumbSize = widget.height - (_padding * 2);

    return RepaintBoundary(
      child: LayoutBuilder(
      builder: (context, constraints) {
        final maxWidth = constraints.maxWidth;
        final maxDrag = (maxWidth - thumbSize - (_padding * 2)).clamp(1.0, double.infinity);
        final offset = _padding + (_progress * maxDrag);
        final labelOpacity = (1.0 - (_progress * 1.4)).clamp(0.0, 1.0);

        return GestureDetector(
          onHorizontalDragUpdate: (d) => _handleDragUpdate(d, maxDrag),
          onHorizontalDragEnd: _handleDragEnd,
          child: Container(
            height: widget.height,
            decoration: BoxDecoration(
              color: widget.trackColor,
              borderRadius: BorderRadius.circular(widget.height / 2),
              border: Border.all(
                color: const Color(0xFFD8D8D8),
                width: 1,
              ),
            ),
            child: Stack(
              alignment: Alignment.center,
              children: [
                // Subtle fill behind thumb as user slides
                if (_progress > 0.01)
                  Positioned(
                    top: 0,
                    bottom: 0,
                    left: 0,
                    width: (offset + thumbSize + _padding).clamp(widget.height, maxWidth),
                    child: Container(
                      decoration: BoxDecoration(
                        color: widget.thumbColor.withValues(alpha: 0.08),
                        borderRadius: BorderRadius.circular(widget.height / 2),
                      ),
                    ),
                  ),

                // Centered label
                IgnorePointer(
                  child: Opacity(
                    opacity: labelOpacity,
                    child: Padding(
                      padding: EdgeInsets.symmetric(horizontal: thumbSize + 16),
                      child: Text(
                        widget.label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontFamily: 'Cairo',
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: widget.textColor,
                        ),
                      ),
                    ),
                  ),
                ),

                // Draggable circular thumb
                Positioned(
                  top: _padding,
                  left: offset,
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 160),
                    width: thumbSize,
                    height: thumbSize,
                    decoration: BoxDecoration(
                      color: _confirmed ? const Color(0xFF16A34A) : widget.thumbColor,
                      shape: BoxShape.circle,
                      boxShadow: [
                        BoxShadow(
                          color: Colors.black.withValues(alpha: 0.16),
                          blurRadius: 6,
                          offset: const Offset(0, 2),
                        ),
                      ],
                    ),
                    child: Icon(
                      _confirmed
                          ? Icons.check_rounded
                          : Icons.chevron_right_rounded,
                      color: widget.iconColor,
                      size: 26,
                      textDirection: TextDirection.ltr,
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    ),
    );
  }
}
